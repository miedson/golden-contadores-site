import { getFreshGoogleReviewsSnapshot } from "@/lib/google-reviews";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const snapshot = await getFreshGoogleReviewsSnapshot();

  return Response.json(snapshot, {
    headers: {
      "Cache-Control": "private, no-store, max-age=0"
    }
  });
}
