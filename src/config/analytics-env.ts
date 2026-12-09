import { getContactAllowedOrigins, getSiteConfiguration } from "./site";
import { isGoogleAnalyticsMeasurementId } from "./analytics-id";
import { readCloudflareWebAnalyticsToken } from "./cloudflare-analytics-token";

export type PublicAnalyticsConfiguration = {
  googleAnalytics:
    | { enabled: false }
    | { enabled: true; measurementId: string };
  cloudflareWebAnalytics:
    | { enabled: false }
    | { enabled: true; token: string };
};

const DISABLED_ANALYTICS_CONFIGURATION: PublicAnalyticsConfiguration = {
  googleAnalytics: { enabled: false },
  cloudflareWebAnalytics: { enabled: false },
};

export function readGoogleAnalyticsMeasurementId(value?: string): string | null {
  const measurementId = value?.trim();
  return measurementId && isGoogleAnalyticsMeasurementId(measurementId)
    ? measurementId
    : null;
}

function readRequestHost(value: string | null): URL | null {
  if (!value || value !== value.trim() || /[\s,/\\@?#]/.test(value)) return null;

  try {
    const url = new URL(`https://${value}`);
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

const INTERNAL_REQUEST_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "[::1]",
  "0.0.0.0",
]);

function isInternalRequestHost(host: URL, requestUrl: URL) {
  return INTERNAL_REQUEST_HOSTNAMES.has(host.hostname) &&
    INTERNAL_REQUEST_HOSTNAMES.has(requestUrl.hostname) &&
    host.port !== "" &&
    host.port === requestUrl.port;
}

function readOfficialRequestOrigin(
  request: Request,
  allowedOrigins: readonly string[],
): string | null {
  let requestUrl: URL;
  try {
    requestUrl = new URL(request.url);
  } catch {
    return null;
  }

  const host = readRequestHost(request.headers.get("host")) ?? requestUrl;
  const hostOrigin = host.origin;
  const forwardedHost = request.headers.get("x-forwarded-host");
  let publicOrigin = hostOrigin;
  if (forwardedHost !== null) {
    const forwarded = readRequestHost(forwardedHost);
    if (!forwarded || !allowedOrigins.includes(forwarded.origin)) return null;
    if (forwarded.origin !== hostOrigin && !isInternalRequestHost(host, requestUrl)) {
      return null;
    }
    publicOrigin = forwarded.origin;
  }
  if (!allowedOrigins.includes(publicOrigin)) return null;

  const forwardedProtocol = request.headers.get("x-forwarded-proto");
  const isHttps = forwardedProtocol === null
    ? requestUrl.protocol === "https:"
    : forwardedProtocol.trim().toLowerCase() === "https";
  return isHttps ? publicOrigin : null;
}

export function getPublicAnalyticsConfiguration(
  request: Request,
  environment: NodeJS.ProcessEnv = process.env,
): PublicAnalyticsConfiguration {
  const site = getSiteConfiguration(environment);
  if (environment.NODE_ENV !== "production" || !site.indexable) {
    return DISABLED_ANALYTICS_CONFIGURATION;
  }

  const allowedOrigins = getContactAllowedOrigins(site.origin, environment.NODE_ENV);
  if (!readOfficialRequestOrigin(request, allowedOrigins)) {
    return DISABLED_ANALYTICS_CONFIGURATION;
  }

  const measurementId = readGoogleAnalyticsMeasurementId(
    environment.GOOGLE_ANALYTICS_MEASUREMENT_ID,
  );
  const cloudflareToken = readCloudflareWebAnalyticsToken(
    environment.CLOUDFLARE_WEB_ANALYTICS_TOKEN,
  );

  return {
    googleAnalytics: measurementId
      ? { enabled: true, measurementId }
      : { enabled: false },
    cloudflareWebAnalytics: cloudflareToken
      ? { enabled: true, token: cloudflareToken }
      : { enabled: false },
  };
}
