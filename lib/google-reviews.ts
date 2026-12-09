import "server-only";
import { z } from "zod";
import { getPrismaClient } from "@/src/database/prisma";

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

const snapshotSchema = z.object({
  rating: z.number().finite().min(0).max(5).nullable(),
  userRatingsTotal: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable(),
  reviews: z.array(z.object({
    authorName: z.string(),
    profilePhotoUrl: z.string().url().optional(),
    rating: z.number().int().min(1).max(5).nullable(),
    relativePublishTimeDescription: z.string(),
    text: z.string()
  }).strict()).max(24)
}).strict();

function validGoogleProfilePhotoUrl(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.port ||
      url.username ||
      url.password ||
      !url.hostname.toLowerCase().endsWith(".googleusercontent.com")
    ) {
      return undefined;
    }
    return url.toString();
  } catch {
    return undefined;
  }
}

/** Returns only a fresh, validated public subset of the temporary worker snapshot. */
export async function getFreshGoogleReviewsSnapshot(input: {
  client?: ReturnType<typeof getPrismaClient>;
  now?: Date;
} = {}): Promise<PublicGoogleReviewsSnapshot | null> {
  try {
    const now = input.now ?? new Date();
    const snapshot = await (input.client ?? getPrismaClient()).googleReviewsSnapshot.findUnique({
      where: { establishmentKey: "golden-contadores" }
    });
    if (!snapshot || snapshot.formatVersion !== 1 || snapshot.expiresAt.getTime() <= now.getTime()) return null;
    const age = now.getTime() - snapshot.fetchedAt.getTime();
    if (age < -5 * 60 * 1_000 || age >= 29 * 24 * 60 * 60 * 1_000) return null;

    const parsed = snapshotSchema.safeParse(snapshot.snapshot);
    if (!parsed.success) return null;

    return {
      rating: parsed.data.rating,
      userRatingsTotal: parsed.data.userRatingsTotal,
      reviews: parsed.data.reviews.map((review, index) => {
        const profilePhotoUrl = validGoogleProfilePhotoUrl(review.profilePhotoUrl);
        return {
          id: `google-review-${index}`,
          authorName: review.authorName,
          rating: review.rating,
          relativePublishTimeDescription: review.relativePublishTimeDescription,
          text: review.text,
          ...(profilePhotoUrl ? { profilePhotoUrl } : {})
        };
      })
    };
  } catch {
    // The institutional home and empty-state endpoint remain available during a database outage.
    return null;
  }
}
