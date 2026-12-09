import { getContactAllowedOrigins, getSiteConfiguration } from "./site";
import { isGoogleAnalyticsMeasurementId } from "./analytics-id";

export type PublicAnalyticsConfiguration =
  | { enabled: false }
  | { enabled: true; measurementId: string };

export function readGoogleAnalyticsMeasurementId(value?: string): string | null {
  const measurementId = value?.trim();
  return measurementId && isGoogleAnalyticsMeasurementId(measurementId)
    ? measurementId
    : null;
}

export function getPublicAnalyticsConfiguration(
  requestOrigin: string,
  environment: NodeJS.ProcessEnv = process.env,
): PublicAnalyticsConfiguration {
  const site = getSiteConfiguration(environment);
  if (environment.NODE_ENV !== "production" || !site.indexable) {
    return { enabled: false };
  }

  let origin: URL;
  try {
    origin = new URL(requestOrigin);
  } catch {
    return { enabled: false };
  }

  if (
    origin.protocol !== "https:" ||
    origin.username ||
    origin.password ||
    origin.port ||
    origin.pathname !== "/" ||
    origin.search ||
    origin.hash
  ) {
    return { enabled: false };
  }

  const allowedOrigins = getContactAllowedOrigins(site.origin, environment.NODE_ENV);
  if (!allowedOrigins.includes(origin.origin)) return { enabled: false };

  const measurementId = readGoogleAnalyticsMeasurementId(
    environment.GOOGLE_ANALYTICS_MEASUREMENT_ID,
  );
  return measurementId ? { enabled: true, measurementId } : { enabled: false };
}
