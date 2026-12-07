import assert from "node:assert/strict";
import test from "node:test";
import { siteverifyIdempotencyKey, verifyContactTurnstile } from "./contact-turnstile";

const now = Date.parse("2026-12-07T12:00:00.000Z");
const input = {
  token: "synthetic-token",
  secret: "synthetic-secret",
  expectedHostname: "golden.example",
  contactKey: "9ab04f2d-4e6c-4df9-9834-fb5a262e2c01",
  idempotencySecret: "synthetic-siteverify-secret"
};

function successfulFetcher(overrides: Record<string, unknown> = {}) {
  let submitted: URLSearchParams | undefined;
  const fetcher: typeof fetch = async (_url, init) => {
    submitted = new URLSearchParams(String(init?.body ?? ""));
    return Response.json({
      success: true,
      hostname: "golden.example",
      action: "contact_request",
      challenge_ts: new Date(now - 20_000).toISOString(),
      ...overrides
    });
  };
  return { fetcher, submitted: () => submitted };
}

test("validates successful Siteverify responses and uses a stable retry key", async () => {
  const harness = successfulFetcher();
  assert.deepEqual(await verifyContactTurnstile({ ...input, now, fetcher: harness.fetcher }), { ok: true });
  const request = harness.submitted();
  assert.equal(request?.get("secret"), input.secret);
  assert.equal(request?.get("response"), input.token);
  assert.equal(request?.get("idempotency_key"), siteverifyIdempotencyKey(input.contactKey, input.token, input.idempotencySecret));
  assert.match(request?.get("idempotency_key") ?? "", /^[0-9a-f-]{36}$/i);
  assert.equal(
    siteverifyIdempotencyKey(input.contactKey, input.token, input.idempotencySecret),
    siteverifyIdempotencyKey(input.contactKey, input.token, input.idempotencySecret)
  );
  assert.notEqual(
    siteverifyIdempotencyKey(input.contactKey, input.token, input.idempotencySecret),
    siteverifyIdempotencyKey(input.contactKey, "different-token", input.idempotencySecret)
  );
});

test("rejects a wrong hostname, action, expired token, or implausibly future challenge", async () => {
  for (const overrides of [
    { hostname: "other.example" },
    { action: "other_action" },
    { challenge_ts: new Date(now - 5 * 60_000 - 1).toISOString() },
    { challenge_ts: new Date(now + 31_000).toISOString() }
  ]) {
    const harness = successfulFetcher(overrides);
    assert.deepEqual(await verifyContactTurnstile({ ...input, now, fetcher: harness.fetcher }), {
      ok: false,
      reason: "rejected"
    });
  }
});

test("classifies duplicate, invalid and malformed Siteverify responses safely", async () => {
  const duplicate = successfulFetcher({ success: false, "error-codes": ["timeout-or-duplicate"] });
  assert.deepEqual(await verifyContactTurnstile({ ...input, now, fetcher: duplicate.fetcher }), {
    ok: false,
    reason: "rejected"
  });

  const malformed: typeof fetch = async () => Response.json({ success: true, hostname: "golden.example" });
  assert.deepEqual(await verifyContactTurnstile({ ...input, now, fetcher: malformed }), {
    ok: false,
    reason: "rejected"
  });

  const unavailable: typeof fetch = async () => new Response("temporarily unavailable", { status: 503 });
  assert.deepEqual(await verifyContactTurnstile({ ...input, now, fetcher: unavailable }), {
    ok: false,
    reason: "unavailable"
  });

  const timeout: typeof fetch = async () => { throw new Error("synthetic network timeout"); };
  assert.deepEqual(await verifyContactTurnstile({ ...input, now, fetcher: timeout }), {
    ok: false,
    reason: "unavailable"
  });
});
