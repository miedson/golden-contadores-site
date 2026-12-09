const GA4_MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{10}$/;

export function isGoogleAnalyticsMeasurementId(value: unknown): value is string {
  return typeof value === "string" && GA4_MEASUREMENT_ID_PATTERN.test(value);
}
