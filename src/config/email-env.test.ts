import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_EMAIL_POLICY, readEmailEnvironment } from "./email-env";

const enabled = {
  EMAIL_NOTIFICATIONS_ENABLED: "true",
  EMAIL_NOTIFICATION_TO: "ops@example.test, accounts@example.test",
  EMAIL_FROM_ADDRESS: "site@example.test",
  BREVO_API_KEY: "brevo_test_key_12345678901234567890",
  RESEND_API_KEY: "re_test_key_12345678901234567890"
};

test("email delivery is disabled by default without requiring provider secrets", () => {
  assert.deepEqual(readEmailEnvironment({}), { enabled: false });
  assert.deepEqual(readEmailEnvironment({ EMAIL_NOTIFICATIONS_ENABLED: "false" }), { enabled: false });
});

test("enabled channel uses internal free-plan policy and ignores removed tuning variables", () => {
  const result = readEmailEnvironment({
    ...enabled,
    EMAIL_FROM_NAME: "attacker-controlled name",
    BREVO_DAILY_LIMIT: "1",
    RESEND_MONTHLY_LIMIT: "1"
  });
  assert.equal(result.enabled, true);
  if (!result.enabled) return;
  assert.deepEqual(result.notificationTo, ["ops@example.test", "accounts@example.test"]);
  assert.equal(result.brevoDailyLimit, 300);
  assert.equal(result.resendDailyLimit, 100);
  assert.equal(result.resendMonthlyLimit, 3000);
  assert.equal(result.fromName, "Golden Contadores");
  assert.deepEqual(result.providerConfigurationIssues, []);
  assert.throws(() => readEmailEnvironment({ ...enabled, EMAIL_NOTIFICATION_TO: "visitor@example.test\r\nBcc:x@example.test" }));
});

test("unit tests can inject a synthetic email quota policy", () => {
  const result = readEmailEnvironment(enabled, {
    brevoDailyLimit: 6,
    resendDailyLimit: 6,
    resendMonthlyLimit: 20
  });
  assert.equal(result.enabled, true);
  if (!result.enabled) return;
  assert.equal(result.brevoDailyLimit, 6);
  assert.equal(result.resendDailyLimit, 6);
  assert.equal(result.resendMonthlyLimit, 20);
  assert.equal(result.quotaMarginPercent, DEFAULT_EMAIL_POLICY.quotaMarginPercent);
});

test("a missing or invalid primary key leaves a valid fallback provider usable", () => {
  const missingBrevo = readEmailEnvironment({ ...enabled, BREVO_API_KEY: undefined });
  assert.equal(missingBrevo.enabled, true);
  if (!missingBrevo.enabled) return;
  assert.equal(missingBrevo.brevoApiKey, undefined);
  assert.equal(missingBrevo.resendApiKey, enabled.RESEND_API_KEY);

  const invalidBrevo = readEmailEnvironment({ ...enabled, BREVO_API_KEY: "bad" });
  assert.equal(invalidBrevo.enabled, true);
  if (!invalidBrevo.enabled) return;
  assert.equal(invalidBrevo.brevoApiKey, undefined);
  assert.equal(invalidBrevo.resendApiKey, enabled.RESEND_API_KEY);
  assert.deepEqual(invalidBrevo.providerConfigurationIssues, ["BREVO"]);
});
