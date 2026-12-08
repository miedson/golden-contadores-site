import { z } from "zod";

export type EmailProviderName = "BREVO" | "RESEND";

export type EmailMessage = {
  fromAddress: string;
  fromName: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
};

export type ProviderQuotaObservation = {
  dailyUsed?: number;
  monthlyUsed?: number;
};

type ObservedResult<T> = T & { quotaObservation?: ProviderQuotaObservation };

export type ProviderSendResult =
  | ObservedResult<{ kind: "accepted"; messageId: string }>
  | ObservedResult<{ kind: "rejected"; code: "PROVIDER_REJECTED" | "PROVIDER_CONFIGURATION" | "PROVIDER_RATE_LIMIT" | "PROVIDER_QUOTA_EXHAUSTED" | "PROVIDER_DAILY_QUOTA_EXHAUSTED" | "PROVIDER_MONTHLY_QUOTA_EXHAUSTED"; retryAfterMs?: number }>
  | ObservedResult<{ kind: "indeterminate"; code: "PROVIDER_TIMEOUT" | "PROVIDER_TRANSPORT" | "PROVIDER_SERVER_ERROR" | "INVALID_PROVIDER_RESPONSE" | "PROVIDER_IDEMPOTENCY_CONFLICT" }>;

export type EmailProviderAdapter = {
  readonly name: EmailProviderName;
  readonly supportsIdempotency: boolean;
  send(input: { message: EmailMessage; idempotencyKey: string }): Promise<ProviderSendResult>;
};

const messageResponse = z.object({ messageId: z.string().min(1).max(255) }).passthrough();
const resendResponse = z.object({ id: z.string().min(1).max(255) }).passthrough();
const errorResponse = z.object({ name: z.string().optional(), code: z.string().optional() }).passthrough();
const MAX_PROVIDER_RESPONSE_BYTES = 16 * 1024;

async function readBoundedJson(response: Response): Promise<unknown | null> {
  const contentLength = response.headers.get("content-length");
  if (contentLength && /^\d+$/.test(contentLength) && Number(contentLength) > MAX_PROVIDER_RESPONSE_BYTES) {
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
      if (total > MAX_PROVIDER_RESPONSE_BYTES) {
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

function retryAfterMs(retryAfter: string | null, resetSeconds: string | null) {
  for (const header of [retryAfter, resetSeconds]) {
    if (!header) continue;
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 24 * 60 * 60 * 1000);
    if (header === retryAfter) {
      const date = Date.parse(header);
      if (!Number.isNaN(date)) return Math.min(Math.max(0, date - Date.now()), 24 * 60 * 60 * 1000);
    }
  }
  return undefined;
}

async function sendRequest(input: {
  url: string;
  headers: Record<string, string>;
  body: unknown;
  timeoutMs: number;
  successSchema: z.ZodType<{ messageId?: string; id?: string }>;
  idempotencyKey?: string;
  quotaHeaders?: { daily: string; monthly: string };
  rateLimitResetHeader?: string;
}): Promise<ProviderSendResult> {
  const headers = { ...input.headers };
  if (input.idempotencyKey) headers["Idempotency-Key"] = input.idempotencyKey;
  let response: Response;
  try {
    response = await fetch(input.url, {
      method: "POST",
      headers,
      body: JSON.stringify(input.body),
      signal: AbortSignal.timeout(input.timeoutMs),
      redirect: "error"
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    return { kind: "indeterminate", code: name === "TimeoutError" || name === "AbortError" ? "PROVIDER_TIMEOUT" : "PROVIDER_TRANSPORT" };
  }

  const observation: ProviderQuotaObservation = {};
  if (input.quotaHeaders) {
    const dailyHeader = response.headers.get(input.quotaHeaders.daily);
    const monthlyHeader = response.headers.get(input.quotaHeaders.monthly);
    if (dailyHeader !== null) {
      const daily = Number(dailyHeader);
      if (Number.isInteger(daily) && daily >= 0) observation.dailyUsed = daily;
    }
    if (monthlyHeader !== null) {
      const monthly = Number(monthlyHeader);
      if (Number.isInteger(monthly) && monthly >= 0) observation.monthlyUsed = monthly;
    }
  }
  const withObservation = <T extends ProviderSendResult>(result: T): T =>
    (Object.keys(observation).length > 0 ? { ...result, quotaObservation: observation } : result) as T;

  const responseBody = await readBoundedJson(response);
  let providerErrorCode = "";
  if (!response.ok) {
    const parsed = errorResponse.safeParse(responseBody);
    if (parsed.success) providerErrorCode = (parsed.data.name ?? parsed.data.code ?? "").toLowerCase();
  }

  if (providerErrorCode === "not_enough_credits") {
    return withObservation({ kind: "rejected", code: "PROVIDER_QUOTA_EXHAUSTED" });
  }
  if (providerErrorCode === "account_under_validation") {
    return withObservation({ kind: "rejected", code: "PROVIDER_CONFIGURATION" });
  }
  if (providerErrorCode === "duplicate_request") {
    return withObservation({ kind: "indeterminate", code: "PROVIDER_SERVER_ERROR" });
  }

  if (response.ok) {
    const parsed = input.successSchema.safeParse(responseBody);
    const messageId = parsed.success ? parsed.data.messageId ?? parsed.data.id : undefined;
    return withObservation(messageId
      ? { kind: "accepted", messageId }
      : { kind: "indeterminate", code: "INVALID_PROVIDER_RESPONSE" });
  }

  if (response.status === 429) {
    const wait = retryAfterMs(
      response.headers.get("retry-after"),
      input.rateLimitResetHeader ? response.headers.get(input.rateLimitResetHeader) : null
    );
    const code = providerErrorCode === "daily_quota_exceeded"
      ? "PROVIDER_DAILY_QUOTA_EXHAUSTED"
      : providerErrorCode === "monthly_quota_exceeded"
        ? "PROVIDER_MONTHLY_QUOTA_EXHAUSTED"
        : providerErrorCode === "daily_quota_exhausted" || providerErrorCode === "monthly_quota_exhausted"
          ? "PROVIDER_QUOTA_EXHAUSTED"
          : "PROVIDER_RATE_LIMIT";
    return withObservation({ kind: "rejected", code, ...(wait === undefined ? {} : { retryAfterMs: wait }) });
  }
  if (response.status === 409 && ["concurrent_idempotent_requests", "invalid_idempotent_request"].includes(providerErrorCode)) {
    return withObservation({ kind: "indeterminate", code: "PROVIDER_IDEMPOTENCY_CONFLICT" });
  }
  if (response.status === 408) {
    return withObservation({ kind: "indeterminate", code: "PROVIDER_SERVER_ERROR" });
  }
  if (response.status === 401 || response.status === 403) {
    return withObservation({ kind: "rejected", code: "PROVIDER_CONFIGURATION" });
  }
  if (response.status >= 500) return withObservation({ kind: "indeterminate", code: "PROVIDER_SERVER_ERROR" });
  return withObservation({ kind: "rejected", code: "PROVIDER_REJECTED" });
}

export function createBrevoAdapter(input: { apiKey: string; timeoutMs: number }): EmailProviderAdapter {
  return {
    name: "BREVO",
    supportsIdempotency: false,
    send: ({ message }) => sendRequest({
      url: "https://api.brevo.com/v3/smtp/email",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": input.apiKey
      },
      body: {
        sender: { name: message.fromName, email: message.fromAddress },
        to: message.to.map((email) => ({ email })),
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text
      },
      timeoutMs: input.timeoutMs,
      successSchema: messageResponse,
      rateLimitResetHeader: "x-sib-ratelimit-reset"
    })
  };
}

export function createResendAdapter(input: { apiKey: string; timeoutMs: number }): EmailProviderAdapter {
  return {
    name: "RESEND",
    supportsIdempotency: true,
    send: ({ message, idempotencyKey }) => sendRequest({
      url: "https://api.resend.com/emails",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        authorization: `Bearer ${input.apiKey}`
      },
      body: {
        from: `${message.fromName} <${message.fromAddress}>`,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text
      },
      idempotencyKey,
      timeoutMs: input.timeoutMs,
      successSchema: resendResponse,
      quotaHeaders: { daily: "x-resend-daily-quota", monthly: "x-resend-monthly-quota" }
    })
  };
}
