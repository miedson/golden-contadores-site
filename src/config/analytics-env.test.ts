import assert from "node:assert/strict";
import test from "node:test";
import {
  getPublicAnalyticsConfiguration,
  readGoogleAnalyticsMeasurementId,
} from "./analytics-env";
import { readCloudflareWebAnalyticsToken } from "./cloudflare-analytics-token";

const TOKEN = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
const production = {
  NODE_ENV: "production",
  SITE_URL: "https://goldencontadores.com.br",
  GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-ABC1234XYZ",
  CLOUDFLARE_WEB_ANALYTICS_TOKEN: TOKEN,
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

const bothEnabled = {
  googleAnalytics: { enabled: true, measurementId: "G-ABC1234XYZ" },
  cloudflareWebAnalytics: { enabled: true, token: TOKEN },
};
const bothDisabled = {
  googleAnalytics: { enabled: false },
  cloudflareWebAnalytics: { enabled: false },
};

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

test("accepts only Cloudflare Web Analytics tokens in the snippet format", () => {
  assert.equal(readCloudflareWebAnalyticsToken(TOKEN), TOKEN);
  assert.equal(readCloudflareWebAnalyticsToken(` ${TOKEN} `), TOKEN);
  for (const value of [
    undefined,
    null,
    "",
    "not-a-token",
    "a1b2c3d4e5f60718293a4b5c6d7e8f9",
    "a1b2c3d4e5f60718293a4b5c6d7e8f9z",
    12345678901234567890123456789012,
  ]) {
    assert.equal(readCloudflareWebAnalyticsToken(value), null, String(value));
  }
});

test("publishes both independent configurations only on official production origins", () => {
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://0.0.0.0:3000/api/analytics/config",
        "127.0.0.1:3000",
        "goldencontadores.com.br",
      ),
      production,
    ),
    bothEnabled,
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://127.0.0.1:3000/api/analytics/config",
        "www.goldencontadores.com.br",
      ),
      production,
    ),
    bothEnabled,
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://0.0.0.0:3000/api/analytics/config",
        "goldencontadores.com.br",
      ),
      { ...production, SITE_URL: "https://www.goldencontadores.com.br" },
    ),
    bothEnabled,
  );
});

test("keeps Cloudflare and GA4 runtime configuration independent", () => {
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br/api/analytics/config",
        "goldencontadores.com.br",
      ),
      {
        ...production,
        GOOGLE_ANALYTICS_MEASUREMENT_ID: "invalid",
      },
    ),
    {
      googleAnalytics: { enabled: false },
      cloudflareWebAnalytics: { enabled: true, token: TOKEN },
    },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br/api/analytics/config",
        "goldencontadores.com.br",
      ),
      {
        ...production,
        CLOUDFLARE_WEB_ANALYTICS_TOKEN: "invalid",
      },
    ),
    {
      googleAnalytics: { enabled: true, measurementId: "G-ABC1234XYZ" },
      cloudflareWebAnalytics: { enabled: false },
    },
  );
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br/api/analytics/config",
        "goldencontadores.com.br",
      ),
      {
        NODE_ENV: "production",
        SITE_URL: production.SITE_URL,
        CLOUDFLARE_WEB_ANALYTICS_TOKEN: TOKEN,
      } as NodeJS.ProcessEnv,
    ),
    {
      googleAnalytics: { enabled: false },
      cloudflareWebAnalytics: { enabled: true, token: TOKEN },
    },
  );
});

test("fails closed for local, staging, preview, subdomain and unapproved hosts", () => {
  assert.deepEqual(
    getPublicAnalyticsConfiguration(
      analyticsRequest(
        "https://goldencontadores.com.br/api/analytics/config",
        "goldencontadores.com.br",
      ),
      { ...production, CLOUDFLARE_WEB_ANALYTICS_TOKEN: "invalid" },
    ),
    { ...bothEnabled, cloudflareWebAnalytics: { enabled: false } },
  );
  for (const [request, environment] of [
    [
      analyticsRequest("http://localhost:3000/api/analytics/config", "localhost", "localhost", "http"),
      { ...production, NODE_ENV: "development" },
    ],
    [
      analyticsRequest("https://staging.golden.example/api/analytics/config", "staging.golden.example"),
      { ...production, SITE_URL: "https://staging.golden.example" },
    ],
    [
      analyticsRequest(
        "https://goldencontadores.com.br.evil.example/api/analytics/config",
        "goldencontadores.com.br.evil.example",
      ),
      production,
    ],
    [
      analyticsRequest(
        "https://fiscal.goldencontadores.com.br/api/analytics/config",
        "fiscal.goldencontadores.com.br",
      ),
      production,
    ],
    [
      analyticsRequest(
        "https://0.0.0.0:3000/api/analytics/config",
        "preview.example",
        "goldencontadores.com.br",
      ),
      production,
    ],
    [
      analyticsRequest(
        "http://127.0.0.1:3000/api/analytics/config",
        "goldencontadores.com.br",
        "attacker.example",
      ),
      production,
    ],
    [
      analyticsRequest(
        "https://goldencontadores.com.br:8443/api/analytics/config",
        "goldencontadores.com.br:8443",
      ),
      production,
    ],
    [
      analyticsRequest(
        "http://127.0.0.1:3000/api/analytics/config",
        "goldencontadores.com.br",
        "goldencontadores.com.br",
        "http, https",
      ),
      production,
    ],
  ] as const) {
    assert.deepEqual(getPublicAnalyticsConfiguration(request, environment), bothDisabled);
  }
});
