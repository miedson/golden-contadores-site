import assert from "node:assert/strict";
import test from "node:test";
import { readGoogleReviewsEnvironment } from "./google-reviews-env";

const disabledEnvironment = {
  GOOGLE_REVIEWS_SYNC_ENABLED: "false",
  GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS: "1",
  GOOGLE_REVIEWS_TARGET_COUNT: "200",
  GOOGLE_PLACE_NAME: "visitor supplied name",
  GOOGLE_BUSINESS_ACCOUNT_ID: "unused-account-id",
  GOOGLE_BUSINESS_ACCOUNT_NAME: "unused-account-name",
  GOOGLE_BUSINESS_LOCATION_ID: "unused-location-id",
  GOOGLE_BUSINESS_CLIENT_ID: "",
  GOOGLE_BUSINESS_CLIENT_SECRET: "",
  GOOGLE_BUSINESS_REFRESH_TOKEN: ""
};

test("Google sync stays disabled by default and uses its internal daily policy", () => {
  assert.deepEqual(readGoogleReviewsEnvironment(disabledEnvironment), {
    enabled: false,
    intervalHours: 24
  });
});

test("enabled Google sync requires OAuth credentials and one exact location resource name", () => {
  assert.throws(
    () => readGoogleReviewsEnvironment({ ...disabledEnvironment, GOOGLE_REVIEWS_SYNC_ENABLED: "true" }),
    /GOOGLE_BUSINESS_LOCATION_NAME.*GOOGLE_BUSINESS_CLIENT_ID.*GOOGLE_BUSINESS_CLIENT_SECRET.*GOOGLE_BUSINESS_REFRESH_TOKEN/
  );

  const config = readGoogleReviewsEnvironment({
    ...disabledEnvironment,
    GOOGLE_REVIEWS_SYNC_ENABLED: "true",
    GOOGLE_BUSINESS_LOCATION_NAME: "accounts/account-1/locations/location-1",
    GOOGLE_BUSINESS_CLIENT_ID: "synthetic-client-id",
    GOOGLE_BUSINESS_CLIENT_SECRET: "synthetic-client-secret",
    GOOGLE_BUSINESS_REFRESH_TOKEN: "synthetic-refresh-token"
  });
  assert.equal(config.enabled, true);
  if (!config.enabled) return;
  assert.equal(config.locationName, "accounts/account-1/locations/location-1");
  assert.equal(config.targetCount, 24);
  assert.equal(config.intervalHours, 24);
  assert.equal(config.placeName, "Golden Contadores");
});

test("Google sync rejects malformed resource names without discovering accounts or locations", () => {
  const enabled = {
    ...disabledEnvironment,
    GOOGLE_REVIEWS_SYNC_ENABLED: "true",
    GOOGLE_BUSINESS_CLIENT_ID: "synthetic-client-id",
    GOOGLE_BUSINESS_CLIENT_SECRET: "synthetic-client-secret",
    GOOGLE_BUSINESS_REFRESH_TOKEN: "synthetic-refresh-token"
  };
  assert.throws(() => readGoogleReviewsEnvironment(enabled), /GOOGLE_BUSINESS_LOCATION_NAME/);
  assert.throws(() => readGoogleReviewsEnvironment({
    ...enabled,
    GOOGLE_BUSINESS_LOCATION_NAME: "accounts/another/locations/location-1/extra"
  }), /GOOGLE_BUSINESS_LOCATION_NAME/);
});
