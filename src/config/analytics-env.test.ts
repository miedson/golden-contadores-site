import assert from "node:assert/strict";
import test from "node:test";
import {
  getPublicAnalyticsConfiguration,
  readGoogleAnalyticsMeasurementId,
} from "./analytics-env";

const production = {
  NODE_ENV: "production",
  SITE_URL: "https://goldencontadores.com.br",
  GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-ABC1234XYZ",
} as NodeJS.ProcessEnv;

test("accepts only GA4 measurement IDs in the documented format", () => {
  assert.equal(readGoogleAnalyticsMeasurementId("G-ABC1234XYZ"), "G-ABC1234XYZ");
  assert.equal(readGoogleAnalyticsMeasurementId(" G-ABC1234XYZ "), "G-ABC1234XYZ");
  for (const value of [
    undefined,
    "",
    "G-ABC1234XY",
    "G-ABC1234XYZ1",
    "g-ABC1234XYZ",
    "UA-12345678-1",
    "G-ABC1234XY?x=1",
  ]) {
    assert.equal(readGoogleAnalyticsMeasurementId(value), null, String(value));
  }
});

test("publishes a valid ID only on official production origins", () => {
  assert.deepEqual(
    getPublicAnalyticsConfiguration("https://goldencontadores.com.br", production),
    { enabled: true, measurementId: "G-ABC1234XYZ" },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration("https://www.goldencontadores.com.br", production),
    { enabled: true, measurementId: "G-ABC1234XYZ" },
  );
});

test("fails closed for missing IDs, invalid IDs, local, staging, previews, and unapproved hosts", () => {
  assert.deepEqual(
    getPublicAnalyticsConfiguration("https://goldencontadores.com.br", {
      ...production,
      GOOGLE_ANALYTICS_MEASUREMENT_ID: "not-a-measurement-id",
    }),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration("https://goldencontadores.com.br", {
      NODE_ENV: "production",
      SITE_URL: production.SITE_URL,
    } as NodeJS.ProcessEnv),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration("http://localhost:3000", {
      ...production,
      NODE_ENV: "development",
    }),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration("https://staging.golden.example", {
      ...production,
      SITE_URL: "https://staging.golden.example",
    }),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration("https://goldencontadores.com.br.evil.example", production),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration("https://goldencontadores.com.br:8443", production),
    { enabled: false },
  );
});
