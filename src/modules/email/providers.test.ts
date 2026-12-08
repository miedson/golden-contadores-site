import assert from "node:assert/strict";
import test from "node:test";
import { createBrevoAdapter, createResendAdapter, type EmailMessage } from "./providers";

const message: EmailMessage = {
  fromAddress: "site@example.test",
  fromName: "Golden Contadores",
  to: ["ops@example.test", "accounts@example.test"],
  subject: "Nova solicitação de contato",
  html: "<p>teste</p>",
  text: "teste"
};

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test("Brevo uses its fixed transactional endpoint and normalizes accepted message IDs", async () => {
  const capture: { request?: { url: string; init: RequestInit } } = {};
  globalThis.fetch = async (input, init) => {
    capture.request = { url: String(input), init: init ?? {} };
    return Response.json({ messageId: "brevo-message-1" }, { status: 201 });
  };
  const adapter = createBrevoAdapter({ apiKey: "secret-test-key", timeoutMs: 1000 });
  const result = await adapter.send({ message, idempotencyKey: "attempt-key" });
  assert.deepEqual(result, { kind: "accepted", messageId: "brevo-message-1" });
  assert.equal(adapter.supportsIdempotency, false);
  assert.ok(capture.request);
  assert.equal(capture.request.url, "https://api.brevo.com/v3/smtp/email");
  assert.equal((capture.request.init.headers as Record<string, string>)["api-key"], "secret-test-key");
  assert.equal(capture.request.init.redirect, "error");
  const body = JSON.parse(String(capture.request.init.body));
  assert.equal(body.to.length, 2);
  assert.equal(body.htmlContent, message.html);
});

test("Resend reuses the persisted Idempotency-Key header and returns its message ID", async () => {
  const capture: { request?: RequestInit } = {};
  globalThis.fetch = async (_input, init) => {
    capture.request = init ?? {};
    return Response.json({ id: "resend-message-1" }, { status: 200 });
  };
  const adapter = createResendAdapter({ apiKey: "re_test_key_1234567890", timeoutMs: 1000 });
  const result = await adapter.send({ message, idempotencyKey: "delivery:attempt-1" });
  assert.deepEqual(result, { kind: "accepted", messageId: "resend-message-1" });
  assert.equal(adapter.supportsIdempotency, true);
  assert.ok(capture.request);
  assert.equal((capture.request.headers as Record<string, string>)["Idempotency-Key"], "delivery:attempt-1");
});

test("explicit rate limiting is safely rejected and Retry-After is normalized", async () => {
  globalThis.fetch = async () => new Response("", {
    status: 429,
    headers: {
      "retry-after": "12",
      "x-resend-daily-quota": "100",
      "x-resend-monthly-quota": "3000"
    }
  });
  const adapter = createResendAdapter({ apiKey: "re_test_key_1234567890", timeoutMs: 1000 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "key" }), {
    kind: "rejected", code: "PROVIDER_RATE_LIMIT", retryAfterMs: 12000,
    quotaObservation: { dailyUsed: 100, monthlyUsed: 3000 }
  });
});

test("Brevo rate-limit reset header is respected independently of email quota", async () => {
  globalThis.fetch = async () => new Response("", {
    status: 429,
    headers: { "x-sib-ratelimit-reset": "23" }
  });
  const adapter = createBrevoAdapter({ apiKey: "secret-test-key", timeoutMs: 1000 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "key" }), {
    kind: "rejected", code: "PROVIDER_RATE_LIMIT", retryAfterMs: 23_000
  });
});

test("explicit Brevo credit exhaustion is a safe quota rejection", async () => {
  globalThis.fetch = async () => Response.json({ code: "not_enough_credits" }, { status: 402 });
  const adapter = createBrevoAdapter({ apiKey: "secret-test-key", timeoutMs: 1000 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "key" }), {
    kind: "rejected", code: "PROVIDER_QUOTA_EXHAUSTED"
  });
});

test("Resend quota errors remain distinct from HTTP rate limiting", async () => {
  globalThis.fetch = async () => Response.json({ name: "daily_quota_exceeded" }, {
    status: 429,
    headers: { "x-resend-daily-quota": "100", "retry-after": "3600" }
  });
  const adapter = createResendAdapter({ apiKey: "re_test_key_1234567890", timeoutMs: 1000 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "quota-key" }), {
    kind: "rejected",
    code: "PROVIDER_DAILY_QUOTA_EXHAUSTED",
    retryAfterMs: 3_600_000,
    quotaObservation: { dailyUsed: 100 }
  });
});

test("server errors and malformed success responses remain indeterminate", async () => {
  const adapter = createBrevoAdapter({ apiKey: "secret-test-key", timeoutMs: 1000 });
  globalThis.fetch = async () => new Response("", { status: 503 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "key-1" }), {
    kind: "indeterminate", code: "PROVIDER_SERVER_ERROR"
  });
  globalThis.fetch = async () => new Response("", { status: 408 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "key-1b" }), {
    kind: "indeterminate", code: "PROVIDER_SERVER_ERROR"
  });
  globalThis.fetch = async () => Response.json({ unexpected: "shape" }, { status: 200 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "key-2" }), {
    kind: "indeterminate", code: "INVALID_PROVIDER_RESPONSE"
  });
  globalThis.fetch = async () => Response.json({ name: "concurrent_idempotent_requests" }, { status: 409 });
  const resend = createResendAdapter({ apiKey: "re_test_key_1234567890", timeoutMs: 1000 });
  assert.deepEqual(await resend.send({ message, idempotencyKey: "key-3" }), {
    kind: "indeterminate", code: "PROVIDER_IDEMPOTENCY_CONFLICT"
  });
});

test("oversized provider responses are bounded and cannot be treated as accepted", async () => {
  const adapter = createBrevoAdapter({ apiKey: "secret-test-key", timeoutMs: 1000 });
  const oversized = JSON.stringify({ messageId: "brevo-message-1", detail: "x".repeat(16 * 1024) });
  globalThis.fetch = async () => new Response(oversized, { status: 201 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "large-success" }), {
    kind: "indeterminate", code: "INVALID_PROVIDER_RESPONSE"
  });

  globalThis.fetch = async () => new Response(oversized, { status: 429 });
  assert.deepEqual(await adapter.send({ message, idempotencyKey: "large-error" }), {
    kind: "rejected", code: "PROVIDER_RATE_LIMIT"
  });
});
