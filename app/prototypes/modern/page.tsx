import { PrototypeStage } from "../_components/PrototypeStage";
import { getFreshGoogleReviewsSnapshot } from "@/lib/google-reviews";
import { connection } from "next/server";

type PageProps = { searchParams: Promise<{ v?: string; data?: string }> };

export default async function ModernPage({ searchParams }: PageProps) {
  await connection();
  const params = await searchParams;
  const reviewsSnapshot = await getFreshGoogleReviewsSnapshot();
  return (
    <PrototypeStage
      initialVariant="modern"
      initialSelection={params.v}
      initialWorstCase={
        params.data === "worst" ||
        (process.env.NODE_ENV !== "production" && reviewsSnapshot === null)
      }
      reviewsSnapshot={reviewsSnapshot}
    />
  );
}
