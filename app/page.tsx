import { HomePage } from "@/components/site/HomePage";
import { getFreshGoogleReviewsSnapshot } from "@/lib/google-reviews";
import { connection } from "next/server";

export default async function InstitutionalHomePage() {
  await connection();
  const reviewsSnapshot = await getFreshGoogleReviewsSnapshot();

  return (
    <HomePage
      reviewsSnapshot={reviewsSnapshot}
      showDevelopmentReviewExamples={process.env.NODE_ENV !== "production" && reviewsSnapshot === null}
    />
  );
}
