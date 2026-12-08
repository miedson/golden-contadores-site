import { z } from "zod";
import type { GoogleReviewsEnvironment } from "../../config/google-reviews-env";

const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVIEWS_URL = "https://mybusiness.googleapis.com/v4";
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_OAUTH_RESPONSE_BYTES = 16 * 1024;
const MAX_REVIEWS_RESPONSE_BYTES = 1024 * 1024;

const oauthResponseSchema = z.object({
  access_token: z.string().min(1).optional(),
  error: z.string().optional()
});
const reviewSchema = z.object({
  comment: z.string().optional(),
  createTime: z.string().datetime({ offset: true }).optional(),
  updateTime: z.string().datetime({ offset: true }).optional(),
  reviewer: z.object({
    displayName: z.string().optional(),
    isAnonymous: z.boolean().optional(),
    profilePhotoUrl: z.string().url().optional()
  }).passthrough().optional(),
  starRating: z.enum(["ONE", "TWO", "THREE", "FOUR", "FIVE"]).optional()
}).passthrough();
const reviewsResponseSchema = z.object({
  averageRating: z.number().finite().min(0).max(5).optional(),
  totalReviewCount: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  reviews: z.array(reviewSchema).optional()
}).passthrough();

export type GoogleReviewSnapshotData = {
  rating: number | null;
  userRatingsTotal: number | null;
  reviews: Array<{
    authorName: string;
    profilePhotoUrl?: string;
    rating: number | null;
    relativePublishTimeDescription: string;
    text: string;
  }>;
};

export type GoogleFailureKind = "transient" | "permanent" | "rate_limit";

export class GoogleReviewsApiError extends Error {
  constructor(
    readonly code: string,
    readonly kind: GoogleFailureKind,
    readonly retryAt: Date | null = null
  ) {
    super(code);
    this.name = "GoogleReviewsApiError";
  }
}

type FetchLike = typeof fetch;

function retryAtFromHeader(value: string | null, now = Date.now()) {
  if (!value) return null;
  const seconds = Number(value);
  const timestamp = Number.isFinite(seconds) && seconds >= 0
    ? now + seconds * 1_000
    : Date.parse(value);
  return Number.isFinite(timestamp) && timestamp > now ? new Date(timestamp) : null;
}

function parseGoogleRating(value?: string) {
  switch (value) {
    case "ONE": return 1;
    case "TWO": return 2;
    case "THREE": return 3;
    case "FOUR": return 4;
    case "FIVE": return 5;
    default: return null;
  }
}

function photoUrl(value?: string, anonymous?: boolean) {
  if (!value || anonymous === true) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.port || url.username || url.password || !url.hostname.toLowerCase().endsWith(".googleusercontent.com")) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

function relativeTime(value?: string) {
  if (!value) return "";
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return "";
  const minutes = Math.round((timestamp - Date.now()) / 60_000);
  const absoluteMinutes = Math.abs(minutes);
  const formatter = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
  if (absoluteMinutes < 60) return formatter.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return formatter.format(days, "day");
  return formatter.format(Math.round(days / 30), "month");
}

function safeApiError(status: number, retryAt: Date | null) {
  if (status === 429) return new GoogleReviewsApiError("GOOGLE_RATE_LIMIT", "rate_limit", retryAt);
  if (status >= 500) return new GoogleReviewsApiError("GOOGLE_UPSTREAM_5XX", "transient", retryAt);
  return new GoogleReviewsApiError(`GOOGLE_HTTP_${status}`, "permanent");
}

async function readBoundedJson(response: Response, maxBytes: number): Promise<unknown | null> {
  const contentLength = response.headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > maxBytes) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(next.value);
    }
  } catch {
    return null;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The response stream can still be settling after cancellation.
    }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

async function requestJson<T>(input: {
  url: string;
  init: RequestInit;
  fetcher: FetchLike;
  signal: AbortSignal;
  parse: (value: unknown) => T;
  oauth?: boolean;
}) {
  let response: Response;
  try {
    response = await input.fetcher(input.url, {
      ...input.init,
      redirect: "manual",
      signal: AbortSignal.any([input.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
    });
  } catch (error) {
    if (input.signal.aborted) throw error;
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new GoogleReviewsApiError("GOOGLE_REQUEST_TIMEOUT", "transient");
    }
    throw new GoogleReviewsApiError("GOOGLE_NETWORK_ERROR", "transient");
  }

  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => undefined);
    throw new GoogleReviewsApiError("GOOGLE_REDIRECT_REJECTED", "permanent");
  }

  if (!response.ok) {
    const retryAt = retryAtFromHeader(response.headers.get("retry-after"));
    let oauthError = "";
    if (input.oauth) {
      const body = await readBoundedJson(response, MAX_OAUTH_RESPONSE_BYTES);
      const parsed = oauthResponseSchema.safeParse(body);
      if (parsed.success) oauthError = parsed.data.error ?? "";
    } else {
      await response.body?.cancel().catch(() => undefined);
    }
    if (oauthError === "invalid_grant") {
      throw new GoogleReviewsApiError("GOOGLE_INVALID_GRANT", "permanent");
    }
    throw safeApiError(response.status, retryAt);
  }

  const body = await readBoundedJson(
    response,
    input.oauth ? MAX_OAUTH_RESPONSE_BYTES : MAX_REVIEWS_RESPONSE_BYTES
  );
  if (body === null) throw new GoogleReviewsApiError("GOOGLE_INVALID_RESPONSE", "permanent");
  try {
    return input.parse(body);
  } catch {
    throw new GoogleReviewsApiError("GOOGLE_INVALID_RESPONSE", "permanent");
  }
}

function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new GoogleReviewsApiError("GOOGLE_INVALID_RESPONSE", "permanent");
  return result.data;
}

export function createGoogleReviewsClient(input: {
  config: Extract<GoogleReviewsEnvironment, { enabled: true }>;
  fetcher?: FetchLike;
  now?: () => Date;
}) {
  const fetcher = input.fetcher ?? fetch;
  const now = input.now ?? (() => new Date());

  async function getAccessToken(signal: AbortSignal) {
    const form = new URLSearchParams({
      client_id: input.config.clientId,
      client_secret: input.config.clientSecret,
      refresh_token: input.config.refreshToken,
      grant_type: "refresh_token"
    });
    const token = await requestJson({
      url: OAUTH_TOKEN_URL,
      init: { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form },
      fetcher,
      signal,
      oauth: true,
      parse: (body) => parseOrThrow(oauthResponseSchema, body)
    });
    if (!token.access_token) throw new GoogleReviewsApiError("GOOGLE_INVALID_TOKEN_RESPONSE", "permanent");
    return token.access_token;
  }

  async function fetchReviews(accessToken: string, locationName: string, signal: AbortSignal) {
    const params = new URLSearchParams({ pageSize: String(input.config.targetCount), orderBy: "updateTime desc" });
    const raw = await requestJson({
      url: `${REVIEWS_URL}/${locationName}/reviews?${params}`,
      init: { headers: { Authorization: `Bearer ${accessToken}` } },
      fetcher,
      signal,
      parse: (body) => parseOrThrow(reviewsResponseSchema, body)
    });
    const reviews = raw.reviews;
    if (!reviews && raw.totalReviewCount !== 0) {
      throw new GoogleReviewsApiError("GOOGLE_INCOMPLETE_RESPONSE", "permanent");
    }
    if ((raw.totalReviewCount ?? 0) > 0 && (!reviews || reviews.length === 0)) {
      throw new GoogleReviewsApiError("GOOGLE_INCOMPLETE_RESPONSE", "permanent");
    }
    if ((reviews?.length ?? 0) > input.config.targetCount) {
      throw new GoogleReviewsApiError("GOOGLE_INCOMPLETE_RESPONSE", "permanent");
    }
    if (
      (reviews?.length ?? 0) > 0 &&
      (raw.totalReviewCount === undefined || raw.averageRating === undefined || raw.totalReviewCount < reviews!.length)
    ) {
      throw new GoogleReviewsApiError("GOOGLE_INCOMPLETE_RESPONSE", "permanent");
    }
    return { ...raw, reviews: reviews ?? [] };
  }

  return {
    async fetchSnapshot(signal: AbortSignal): Promise<{ data: GoogleReviewSnapshotData; placeName: string }> {
      const accessToken = await getAccessToken(signal);
      const response = await fetchReviews(accessToken, input.config.locationName, signal);
      return {
        placeName: input.config.placeName || input.config.locationName,
        data: {
          rating: response.averageRating ?? null,
          userRatingsTotal: response.totalReviewCount ?? null,
          reviews: response.reviews.map((review) => {
            const publishTime = review.createTime || review.updateTime;
            const reviewer = review.reviewer;
            const image = photoUrl(reviewer?.profilePhotoUrl, reviewer?.isAnonymous);
            return {
              authorName: reviewer?.displayName ?? "",
              ...(image ? { profilePhotoUrl: image } : {}),
              rating: parseGoogleRating(review.starRating),
              relativePublishTimeDescription: relativeTime(publishTime),
              text: review.comment ?? ""
            };
          })
        }
      };
    },
    now
  };
}
