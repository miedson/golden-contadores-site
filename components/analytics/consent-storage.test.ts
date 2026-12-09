import assert from "node:assert/strict";
import test from "node:test";
import {
  COOKIE_CONSENT_POLICY_VERSION,
  COOKIE_CONSENT_VALIDITY_MS,
  createCookieConsentPreference,
  parseCookieConsentPreference,
} from "./consent-storage";

test("stores only version, categories, and the decision timestamp", () => {
  const decidedAt = new Date("2026-12-09T12:00:00.000Z");
  const preference = createCookieConsentPreference(true, decidedAt);
  assert.deepEqual(Object.keys(preference).sort(), ["categories", "decidedAt", "policyVersion"]);
  assert.deepEqual(preference.categories, { essential: true, analytics: true });
  assert.equal(preference.policyVersion, COOKIE_CONSENT_POLICY_VERSION);
  assert.equal(preference.decidedAt, decidedAt.toISOString());
});

test("accepts an unexpired current preference and rejects stale or malformed choices", () => {
  const decidedAt = new Date("2026-12-01T12:00:00.000Z");
  const raw = JSON.stringify(createCookieConsentPreference(false, decidedAt));
  assert.deepEqual(
    parseCookieConsentPreference(raw, decidedAt.getTime() + COOKIE_CONSENT_VALIDITY_MS - 1),
    createCookieConsentPreference(false, decidedAt),
  );
  assert.equal(
    parseCookieConsentPreference(raw, decidedAt.getTime() + COOKIE_CONSENT_VALIDITY_MS),
    null,
  );
  assert.equal(
    parseCookieConsentPreference(JSON.stringify({ ...JSON.parse(raw), policyVersion: "0.9.0" })),
    null,
  );
  assert.equal(parseCookieConsentPreference("not-json"), null);
  assert.equal(
    parseCookieConsentPreference(JSON.stringify({ ...JSON.parse(raw), email: "visitor@example.com" })),
    null,
  );
});
