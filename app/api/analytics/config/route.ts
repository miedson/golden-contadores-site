import { getPublicAnalyticsConfiguration } from "@/src/config/analytics-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return Response.json(
    getPublicAnalyticsConfiguration(request),
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "Vary": "Host",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
