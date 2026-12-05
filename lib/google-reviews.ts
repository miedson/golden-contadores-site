import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type GoogleReview = {
  authorName: string;
  authorUrl: string;
  profilePhotoUrl: string;
  rating: number;
  relativePublishTimeDescription: string;
  text: string;
  translatedText?: string;
  publishTime?: string;
  languageCode?: string;
};

export type GoogleReviewsPayload = {
  source?: string;
  placeName?: string;
  rating: number;
  userRatingsTotal: number;
  fetchedAt?: string;
  reviews: GoogleReview[];
};

export type PublicGoogleReview = {
  id: string;
  authorName: string;
  rating: number | null;
  relativePublishTimeDescription: string;
  text: string;
};

export type PublicGoogleReviewsSnapshot = {
  rating: number | null;
  userRatingsTotal: number | null;
  reviews: PublicGoogleReview[];
};

type SyncStatus = {
  status?: "running" | "success" | "failed";
  fetchedAt?: string;
  message?: string;
};

const projectRoot = process.cwd();
const runtimeFilePath = path.resolve(
  projectRoot,
  process.env.GOOGLE_REVIEWS_FILE_PATH || "data/google-reviews.json"
);
const syncStatusFilePath = path.resolve(
  path.dirname(runtimeFilePath),
  process.env.GOOGLE_REVIEWS_SYNC_STATUS_FILE_PATH || "google-reviews.sync-status.json"
);
const seedFilePath = path.resolve(projectRoot, "data/google-reviews.seed.json");
const MAX_GOOGLE_CONTENT_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const fallbackPayload: GoogleReviewsPayload = {
  rating: 0,
  userRatingsTotal: 0,
  reviews: []
};

function readJsonFile<T = GoogleReviewsPayload | SyncStatus>(filePath: string) {
  if (!existsSync(filePath)) {
    return null;
  }

  try {
    return JSON.parse(readFileSync(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

function isValidGoogleReviewsPayload(payload: GoogleReviewsPayload | null): payload is GoogleReviewsPayload {
  if (!payload || payload.source !== "google-business-profile-api") {
    return false;
  }

  if (!payload.placeName || !payload.fetchedAt) {
    return false;
  }

  if (!Array.isArray(payload.reviews) || payload.reviews.length === 0) {
    return false;
  }

  return true;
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
 * Unlike getGoogleReviews(), this never falls back to the versioned demo seed.
 */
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

    if (!text.trim() && !authorName && rating === null && !relativePublishTimeDescription) {
      return [];
    }

    return [{
      id: "google-review-" + index,
      authorName,
      rating,
      relativePublishTimeDescription,
      text
    }];
  });

  const rating = validAverageRating(payload.rating);
  const userRatingsTotal = validReviewCount(payload.userRatingsTotal);
  if (rating === null && userRatingsTotal === null && reviews.length === 0) {
    return null;
  }

  return { rating, userRatingsTotal, reviews };
}

export async function getGoogleReviews() {
  const runtimePayload = readJsonFile<GoogleReviewsPayload>(runtimeFilePath);

  if (isValidGoogleReviewsPayload(runtimePayload)) {
    return runtimePayload;
  }

  const syncStatus = readJsonFile<SyncStatus>(syncStatusFilePath);

  if (syncStatus?.status === "failed" || syncStatus?.status === "running" || !syncStatus) {
    return readJsonFile<GoogleReviewsPayload>(seedFilePath) ?? fallbackPayload;
  }

  return readJsonFile<GoogleReviewsPayload>(seedFilePath) ?? fallbackPayload;
}
