import { HomePage } from "@/components/site/HomePage";

export const dynamic = "force-static";

export default function InstitutionalHomePage() {
  return (
    <HomePage
      showDevelopmentReviewExamples={process.env.NODE_ENV !== "production"}
    />
  );
}
