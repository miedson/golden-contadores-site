import assert from "node:assert/strict";
import test from "node:test";
import { readGoogleReviewsEnvironment } from "./google-reviews-env";

const disabledEnvironment = {
  GOOGLE_REVIEWS_SYNC_ENABLED: "false",
  GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS: "24",
  GOOGLE_REVIEWS_TARGET_COUNT: "24",
  GOOGLE_BUSINESS_CLIENT_ID: "",
  GOOGLE_BUSINESS_CLIENT_SECRET: "",
  GOOGLE_BUSINESS_REFRESH_TOKEN: ""
};

test("Google sync is disabled by default and accepts blank local secrets", () => {
  assert.deepEqual(readGoogleReviewsEnvironment(disabledEnvironment), {
    enabled: false,
    intervalHours: 24
  });
});

test("enabled Google sync requires the existing OAuth credentials", () => {
  assert.throws(
    () => readGoogleReviewsEnvironment({ ...disabledEnvironment, GOOGLE_REVIEWS_SYNC_ENABLED: "true" }),
    /GOOGLE_BUSINESS_CLIENT_ID.*GOOGLE_BUSINESS_CLIENT_SECRET.*GOOGLE_BUSINESS_REFRESH_TOKEN/
  );
});

test("Google sync preserves configured account and location identifiers and caps reviews at 24", () => {
  const config = readGoogleReviewsEnvironment({
    ...disabledEnvironment,
    GOOGLE_REVIEWS_SYNC_ENABLED: "true",
    GOOGLE_BUSINESS_CLIENT_ID: "synthetic-client-id",
    GOOGLE_BUSINESS_CLIENT_SECRET: "synthetic-client-secret",
    GOOGLE_BUSINESS_REFRESH_TOKEN: "synthetic-refresh-token",
    GOOGLE_BUSINESS_ACCOUNT_ID: "account-1",
    GOOGLE_BUSINESS_LOCATION_ID: "location-1",
    GOOGLE_REVIEWS_TARGET_COUNT: "24"
  });
  assert.equal(config.enabled, true);
  if (!config.enabled) return;
  assert.equal(config.accountName, "accounts/account-1");
  assert.equal(config.locationName, "accounts/account-1/locations/location-1");
  assert.equal(config.targetCount, 24);
});

test("enabled sync requires the configured existing account and location instead of discovering them", () => {
  const enabled = {
    ...disabledEnvironment,
    GOOGLE_REVIEWS_SYNC_ENABLED: "true",
    GOOGLE_BUSINESS_CLIENT_ID: "synthetic-client-id",
    GOOGLE_BUSINESS_CLIENT_SECRET: "synthetic-client-secret",
    GOOGLE_BUSINESS_REFRESH_TOKEN: "synthetic-refresh-token"
  };
  assert.throws(() => readGoogleReviewsEnvironment(enabled), /conta e a localização existentes/);
  assert.throws(() => readGoogleReviewsEnvironment({ ...enabled, GOOGLE_BUSINESS_ACCOUNT_ID: "account-1" }), /conta e a localização existentes/);
  assert.throws(() => readGoogleReviewsEnvironment({
    ...enabled,
    GOOGLE_BUSINESS_ACCOUNT_ID: "account-1",
    GOOGLE_BUSINESS_LOCATION_NAME: "accounts/another-account/locations/location-1"
  }), /conta e a localização existentes/);
});

test("Google sync rejects larger review counts and unsafe frequency settings", () => {
  const enabled = {
    ...disabledEnvironment,
    GOOGLE_REVIEWS_SYNC_ENABLED: "true",
    GOOGLE_BUSINESS_CLIENT_ID: "synthetic-client-id",
    GOOGLE_BUSINESS_CLIENT_SECRET: "synthetic-client-secret",
    GOOGLE_BUSINESS_REFRESH_TOKEN: "synthetic-refresh-token"
  };
  assert.throws(() => readGoogleReviewsEnvironment({ ...enabled, GOOGLE_REVIEWS_TARGET_COUNT: "25" }));
  assert.throws(() => readGoogleReviewsEnvironment({ ...enabled, GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS: "1" }));
});
