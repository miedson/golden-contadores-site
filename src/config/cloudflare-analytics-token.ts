const CLOUDFLARE_WEB_ANALYTICS_TOKEN_PATTERN = /^[a-f0-9]{32}$/i;

export function readCloudflareWebAnalyticsToken(value?: unknown): string | null {
  if (typeof value !== "string") return null;
  const token = value.trim();
  return token && CLOUDFLARE_WEB_ANALYTICS_TOKEN_PATTERN.test(token) ? token : null;
}
