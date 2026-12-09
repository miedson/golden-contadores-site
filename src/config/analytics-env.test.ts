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

function analyticsRequest(
  url: string,
  host: string,
  forwardedHost = host,
  forwardedProtocol = "https",
) {
  return new Request(url, {
    headers: {
      Host: host,
      "X-Forwarded-Host": forwardedHost,
      "X-Forwarded-Proto": forwardedProtocol,
    },
  });
}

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
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://0.0.0.0:3000/api/analytics/config",
        "127.0.0.1:3000",
        "goldencontadores.com.br",
      ),
      production,
    ),
    { enabled: true, measurementId: "G-ABC1234XYZ" },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://127.0.0.1:3000/api/analytics/config",
        "www.goldencontadores.com.br",
      ),
      production,
    ),
    { enabled: true, measurementId: "G-ABC1234XYZ" },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://0.0.0.0:3000/api/analytics/config",
        "goldencontadores.com.br",
      ),
      { ...production, SITE_URL: "https://www.goldencontadores.com.br" },
    ),
    { enabled: true, measurementId: "G-ABC1234XYZ" },
  );
});

test("fails closed for missing IDs, invalid IDs, local, staging, previews, and unapproved hosts", () => {
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br/api/analytics/config",
        "goldencontadores.com.br",
      ),
      { ...production, GOOGLE_ANALYTICS_MEASUREMENT_ID: "not-a-measurement-id" },
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br/api/analytics/config",
        "goldencontadores.com.br",
      ),
      { NODE_ENV: "production", SITE_URL: production.SITE_URL } as NodeJS.ProcessEnv,
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest("http://localhost:3000/api/analytics/config", "localhost", "localhost", "http"),
      { ...production, NODE_ENV: "development" },
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest("https://staging.golden.example/api/analytics/config", "staging.golden.example"),
      { ...production, SITE_URL: "https://staging.golden.example" },
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br.evil.example/api/analytics/config",
        "goldencontadores.com.br.evil.example",
      ),
      production,
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "http://127.0.0.1:3000/api/analytics/config",
        "goldencontadores.com.br",
        "attacker.example",
      ),
      production,
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://0.0.0.0:3000/api/analytics/config",
        "preview.example",
        "goldencontadores.com.br",
      ),
      production,
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br:8443/api/analytics/config",
        "goldencontadores.com.br:8443",
      ),
      production,
    ),
    { enabled: false },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "http://127.0.0.1:3000/api/analytics/config",
        "goldencontadores.com.br",
        "goldencontadores.com.br",
        "http, https",
      ),
      production,
    ),
    { enabled: false },
  );
});
