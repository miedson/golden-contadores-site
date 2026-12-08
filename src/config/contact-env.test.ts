import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import { isContactIntakeAvailable, readContactEnvironment } from "./contact-env";

const validEnvironment = () => ({
  CONTACT_FORM_ENABLED: "true",
  CONTACT_NOTIFICATION_CHANNEL_CONFIGURED: "true",
  CONTACT_TURNSTILE_SITE_KEY: "0x4AAAAAAAGoldenSyntheticSiteKey",
  CONTACT_TURNSTILE_SECRET_KEY: "0x4AAAAAAAGoldenSyntheticSecretKey",
  SITE_URL: "https://golden.example",
  CONTACT_RATE_LIMIT_SECRET: randomBytes(32).toString("base64"),
  CONTACT_IDEMPOTENCY_SECRET: randomBytes(32).toString("base64"),
  NODE_ENV: "test"
});

test("the contact flag defaults off and ignores unavailable integration credentials", () => {
  assert.deepEqual(readContactEnvironment({}), { requested: false, configured: true });
  assert.deepEqual(readContactEnvironment({
    CONTACT_FORM_ENABLED: "false",
    CONTACT_TURNSTILE_SECRET_KEY: "invalid"
  }), { requested: false, configured: true });
  assert.equal(readContactEnvironment({ CONTACT_FORM_ENABLED: "yes" }).configured, false);
});

test("enabled contact intake requires valid server-side settings but does not throw", () => {
  const missing = readContactEnvironment({ CONTACT_FORM_ENABLED: "true" });
  assert.deepEqual(missing, { requested: true, configured: false });

  const configured = readContactEnvironment(validEnvironment());
  assert.equal(configured.requested, true);
  assert.equal(configured.configured, true);
  if (configured.configured && configured.requested) {
    assert.deepEqual(configured.allowedOrigins, ["https://golden.example"]);
    assert.equal(configured.siteKey, "0x4AAAAAAAGoldenSyntheticSiteKey");
    assert.equal("secretKey" in configured, true);
  }

  const withPreviousSecret = readContactEnvironment({
    ...validEnvironment(),
    CONTACT_IDEMPOTENCY_PREVIOUS_SECRET: randomBytes(32).toString("base64")
  });
  assert.equal(withPreviousSecret.configured, true);
  if (withPreviousSecret.configured && withPreviousSecret.requested) {
    assert.equal(typeof withPreviousSecret.previousIdempotencySecret, "string");
  }

  assert.equal(readContactEnvironment({
    ...validEnvironment(),
    CONTACT_IDEMPOTENCY_PREVIOUS_SECRET: "invalid"
  }).configured, false);
});

test("the canonical URL rejects paths, insecure remote origins and credentials", () => {
  for (const siteUrl of [
    "https://golden.example/contact",
    "http://golden.example",
    "https://user@golden.example",
    "https://golden.example?next=https://staging.example"
  ]) {
    assert.equal(readContactEnvironment({ ...validEnvironment(), SITE_URL: siteUrl }).configured, false);
  }

  assert.equal(readContactEnvironment({
    ...validEnvironment(),
    SITE_URL: "http://localhost:3000",
    NODE_ENV: "development"
  }).configured, true);
});

test("the official production URL permits its live www alias without trusting request headers", () => {
  const config = readContactEnvironment({
    ...validEnvironment(),
    SITE_URL: "https://goldencontadores.com.br",
    NODE_ENV: "production"
  });
  assert.equal(config.configured, true);
  if (config.configured && config.requested) {
    assert.deepEqual(config.allowedOrigins, [
      "https://goldencontadores.com.br",
      "https://www.goldencontadores.com.br"
    ]);
  }
});

test("production refuses Cloudflare's documented test-key families", () => {
  const environment = validEnvironment();
  environment.NODE_ENV = "production";
  environment.CONTACT_TURNSTILE_SITE_KEY = "1x00000000000000000000AA";
  assert.equal(readContactEnvironment(environment).configured, false);
});

test("activation requires enabled config, an operational handler and privacy approval", () => {
  const config = readContactEnvironment(validEnvironment());
  assert.equal(isContactIntakeAvailable(config, { notificationHandlerOperational: false, notificationChannelConfigured: true, privacyApproved: false }), false);
  assert.equal(isContactIntakeAvailable(config, { notificationHandlerOperational: true, notificationChannelConfigured: false, privacyApproved: true }), false);
  assert.equal(isContactIntakeAvailable(config, { notificationHandlerOperational: true, notificationChannelConfigured: true, privacyApproved: false }), false);
  assert.equal(isContactIntakeAvailable(config, { notificationHandlerOperational: true, notificationChannelConfigured: true, privacyApproved: true }), true);
});
