import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type PublicGoogleReview = {
  id: string;
  authorName: string;
  profilePhotoUrl?: string;
  rating: number | null;
  relativePublishTimeDescription: string;
  text: string;
};

export type PublicGoogleReviewsSnapshot = {
  rating: number | null;
  userRatingsTotal: number | null;
  reviews: PublicGoogleReview[];
};

const projectRoot = process.cwd();
const runtimeFilePath = path.resolve(
  /* turbopackIgnore: true */
  projectRoot,
  process.env.GOOGLE_REVIEWS_FILE_PATH || "data/google-reviews.json"
);
const MAX_GOOGLE_CONTENT_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function readJsonFile<T>(filePath: string) {
  if (!existsSync(filePath)) {
    return null;
  }

  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function validAverageRating(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 5
    ? value
    : null;
}

function validReviewCount(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;
}

function validIndividualRating(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5
    ? value
    : null;
}

/**
 * Returns only a fresh, public subset of the worker snapshot.
 */
function validGoogleProfilePhotoUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;

  try {
    const url = new URL(value);
    const isGoogleUserContentHost = url.hostname.toLowerCase().endsWith(".googleusercontent.com");

    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      !isGoogleUserContentHost
    ) {
      return undefined;
    }

    return url.toString();
  } catch {
    return undefined;
  }
}

export async function getFreshGoogleReviewsSnapshot(): Promise<PublicGoogleReviewsSnapshot | null> {
  const payload = readJsonFile<Record<string, unknown>>(runtimeFilePath);

  if (
    !payload ||
    payload.source !== "google-business-profile-api" ||
    typeof payload.placeName !== "string" ||
    !payload.placeName.trim() ||
    typeof payload.fetchedAt !== "string" ||
    !Array.isArray(payload.reviews)
  ) {
    return null;
  }

  const fetchedAt = Date.parse(payload.fetchedAt);
  const age = Date.now() - fetchedAt;
  if (!Number.isFinite(fetchedAt) || age < -5 * 60 * 1000 || age >= MAX_GOOGLE_CONTENT_AGE_MS) {
    return null;
  }

  const reviews: PublicGoogleReview[] = payload.reviews.flatMap((value, index) => {
    if (!isObject(value)) return [];

    const text = typeof value.text === "string" ? value.text : "";
    const sourceName = typeof value.authorName === "string" ? value.authorName : "";
    const authorName = sourceName === "Cliente Google" ? "" : sourceName;
    const relativePublishTimeDescription =
      typeof value.relativePublishTimeDescription === "string"
        ? value.relativePublishTimeDescription
        : "";
    const rating = validIndividualRating(value.rating);
    const profilePhotoUrl = authorName ? validGoogleProfilePhotoUrl(value.profilePhotoUrl) : undefined;

    if (!text.trim() && !authorName && rating === null && !relativePublishTimeDescription) {
      return [];
    }

    return [{
      id: "google-review-" + index,
      authorName,
      rating,
      relativePublishTimeDescription,
      text,
      ...(profilePhotoUrl ? { profilePhotoUrl } : {})
    }];
  });

  const rating = validAverageRating(payload.rating);
  const userRatingsTotal = validReviewCount(payload.userRatingsTotal);
  if (rating === null && userRatingsTotal === null && reviews.length === 0) {
    return null;
  }

  return { rating, userRatingsTotal, reviews };
}
