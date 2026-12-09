import { getPublicAnalyticsConfiguration } from "@/src/config/analytics-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  let requestOrigin = "";
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    // Malformed request URLs receive the disabled configuration.
  }

  return Response.json(
    getPublicAnalyticsConfiguration(requestOrigin),
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "Vary": "Host",
        "X-Content-Type-Options": "nosniff",
      },
    },
  );
}
