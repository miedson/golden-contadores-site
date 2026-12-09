import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { readContactEnvironment } from "../../config/contact-env";
import { fingerprintContactRequest } from "./contact-fingerprint";
import {
  createContactPostHandler,
  getPublicContactConfiguration,
  CONTACT_REQUEST_MAX_BYTES,
  type ContactRouteDependencies
} from "./contact-http";
import { CONTACT_GLOBAL_RATE_LIMIT_SUBJECT } from "./contact-rate-limit";

const environment = readContactEnvironment({
  CONTACT_FORM_ENABLED: "true",
  CONTACT_TURNSTILE_SITE_KEY: "0x4AAAAAAAGoldenSyntheticSiteKey",
  CONTACT_TURNSTILE_SECRET_KEY: "0x4AAAAAAAGoldenSyntheticSecretKey",
  SITE_URL: "https://golden.example",
  CONTACT_RATE_LIMIT_SECRET: Buffer.alloc(32, 1).toString("base64"),
  CONTACT_IDEMPOTENCY_SECRET: Buffer.alloc(32, 2).toString("base64"),
  NODE_ENV: "test"
});

const validPayload = {
  name: "João da Silva",
  whatsapp: "(98) 98123-4567",
  email: "joao@example.test",
  reasonId: "topic:other",
  notes: "Mensagem sintética.",
  origin: "header",
  turnstileToken: "synthetic-valid-token",
  honeypot: ""
};

function createHarness(initialEnvironment = environment) {
  const submissions = new Map<string, { fingerprint: string; state: "verifying" | "committed"; token: string }>();
  const events: string[] = [];
  const counters = { verify: 0, persist: 0, attemptLimits: 0, globalAttemptLimits: 0, addressAttemptLimits: 0, addressReads: 0, submissionLimits: 0 };
  let nextLimit: { allowed: boolean; retryAfter: number } = { allowed: true, retryAfter: 600 };
  let nextGlobalLimit = nextLimit;
  let contactEnvironment = initialEnvironment;

  const dependencies: ContactRouteDependencies = {
    readEnvironment: () => contactEnvironment,
    getAddress: () => { counters.addressReads += 1; return "198.51.100.7"; },
    hashAddress: () => "a".repeat(64),
    consumeRateLimit: async (scope, subjectHash) => {
      if (scope === "attempt" && subjectHash === CONTACT_GLOBAL_RATE_LIMIT_SUBJECT) {
        counters.globalAttemptLimits += 1;
        return nextGlobalLimit;
      }
      if (scope === "attempt") {
        counters.attemptLimits += 1;
        counters.addressAttemptLimits += 1;
      } else {
        counters.submissionLimits += 1;
      }
      return nextLimit;
    },
    fingerprint: fingerprintContactRequest,
    begin: async (key, fingerprint, acceptedFingerprints) => {
      const current = submissions.get(key);
      if (current) {
        if (!acceptedFingerprints.includes(current.fingerprint)) return { state: "conflict" };
        if (current.state === "committed") return { state: "committed" };
        return { state: "busy", retryAfter: 1 };
      }
      const token = randomUUID();
      submissions.set(key, { fingerprint, state: "verifying", token });
      return { state: "claimed", token, fingerprint };
    },
    release: async (key, token) => {
      if (submissions.get(key)?.token === token) submissions.delete(key);
    },
    verifyTurnstile: async ({ token }) => {
      counters.verify += 1;
      return token === "synthetic-valid-token" ? { ok: true } : { ok: false, reason: "rejected" };
    },
    persist: async (_data, key, _fingerprint, token) => {
      const submission = submissions.get(key);
      assert.equal(submission?.token, token);
      counters.persist += 1;
      if (submission) submission.state = "committed";
      return { id: randomUUID() };
    },
    logger: (event) => events.push(event),
    requestId: randomUUID
  };

  return {
    post: (request: Request) => createContactPostHandler(dependencies, 10)(request),
    events,
    counters,
    submissions,
    setLimit(result: { allowed: boolean; retryAfter: number }) { nextLimit = result; nextGlobalLimit = result; },
    setGlobalLimit(result: { allowed: boolean; retryAfter: number }) { nextGlobalLimit = result; },
    setAddressLimit(result: { allowed: boolean; retryAfter: number }) { nextLimit = result; },
    disable() { contactEnvironment = readContactEnvironment({ CONTACT_FORM_ENABLED: "false" }); },
    setEnvironment(value: typeof contactEnvironment) { contactEnvironment = value; }
  };
}

function environmentWithIdempotencyKeys(currentSecret: string, previousSecret?: string) {
  return readContactEnvironment({
    CONTACT_FORM_ENABLED: "true",
    CONTACT_TURNSTILE_SITE_KEY: "0x4AAAAAAAGoldenSyntheticSiteKey",
    CONTACT_TURNSTILE_SECRET_KEY: "0x4AAAAAAAGoldenSyntheticSecretKey",
    SITE_URL: "https://golden.example",
    CONTACT_RATE_LIMIT_SECRET: Buffer.alloc(32, 1).toString("base64"),
    CONTACT_IDEMPOTENCY_SECRET: currentSecret,
    ...(previousSecret ? { CONTACT_IDEMPOTENCY_PREVIOUS_SECRET: previousSecret } : {}),
    NODE_ENV: "test"
  });
}

function makeRequest(
  payload: unknown = validPayload,
  key = randomUUID(),
  headers: Record<string, string> = {}
) {
  return new Request("https://golden.example/api/contact", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://golden.example",
      "sec-fetch-site": "same-origin",
      "cf-connecting-ip": "198.51.100.7",
      "idempotency-key": key,
      ...headers
    },
    body: typeof payload === "string" ? payload : JSON.stringify(payload)
  });
}

async function responseJson(response: Response) {
  return await response.json() as Record<string, unknown>;
}

test("accepts a valid request and returns only a sanitized receipt", async () => {
  const harness = createHarness();
  const response = await harness.post(makeRequest());
  const body = await responseJson(response);

  assert.equal(response.status, 201);
  assert.equal(response.headers.get("cache-control"), "no-store, max-age=0");
  assert.match(response.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/i);
  assert.deepEqual(body, {
    ok: true,
    code: "CONTACT_RECEIVED",
    message: "Recebemos sua solicitação! Nossa equipe entrará em contato com você em breve."
  });
  assert.equal(JSON.stringify(body).includes("João"), false);
  assert.equal(harness.counters.persist, 1);
});

test("public contact availability follows the flag and fails closed on invalid settings", async () => {
  assert.deepEqual(getPublicContactConfiguration(environment), {
    available: true,
    siteKey: "0x4AAAAAAAGoldenSyntheticSiteKey"
  });

  const disabledEnvironment = readContactEnvironment({ CONTACT_FORM_ENABLED: "false" });
  assert.deepEqual(getPublicContactConfiguration(disabledEnvironment), { available: false });
  assert.equal((await createHarness(disabledEnvironment).post(makeRequest())).status, 503);

  const invalidEnvironment = readContactEnvironment({
    CONTACT_FORM_ENABLED: "true",
    CONTACT_TURNSTILE_SITE_KEY: "0x4AAAAAAAGoldenSyntheticSiteKey",
    CONTACT_TURNSTILE_SECRET_KEY: "0x4AAAAAAAGoldenSyntheticSecretKey",
    SITE_URL: "https://golden.example",
    CONTACT_RATE_LIMIT_SECRET: "invalid",
    CONTACT_IDEMPOTENCY_SECRET: Buffer.alloc(32, 2).toString("base64"),
    NODE_ENV: "test"
  });
  assert.deepEqual(getPublicContactConfiguration(invalidEnvironment), { available: false });
  const invalidRequest = createHarness(invalidEnvironment);
  assert.equal((await invalidRequest.post(makeRequest())).status, 503);
  assert.equal(invalidRequest.counters.attemptLimits, 0);
  assert.equal(invalidRequest.counters.persist, 0);
});

test("accepts an idempotent replay signed with the previous key during rotation", async () => {
  const oldSecret = Buffer.alloc(32, 3).toString("base64");
  const newSecret = Buffer.alloc(32, 4).toString("base64");
  const harness = createHarness(environmentWithIdempotencyKeys(oldSecret));
  const idempotencyKey = randomUUID();

  assert.equal((await harness.post(makeRequest(validPayload, idempotencyKey))).status, 201);
  harness.setEnvironment(environmentWithIdempotencyKeys(newSecret));
  assert.equal((await harness.post(makeRequest(validPayload, idempotencyKey))).status, 409);
  harness.setEnvironment(environmentWithIdempotencyKeys(newSecret, oldSecret));
  assert.equal((await harness.post(makeRequest(validPayload, idempotencyKey))).status, 200);
  assert.equal(harness.counters.verify, 1);
  assert.equal(harness.counters.persist, 1);
});

test("rejects malformed JSON, unsupported content types, oversized streams and unexpected fields", async () => {
  const malformed = await createHarness().post(makeRequest("{"));
  assert.equal(malformed.status, 400);

  const wrongType = await createHarness().post(makeRequest(validPayload, randomUUID(), { "content-type": "text/plain" }));
  assert.equal(wrongType.status, 415);

  const oversizedPayload = { ...validPayload, notes: "x".repeat(CONTACT_REQUEST_MAX_BYTES) };
  const tooLarge = await createHarness().post(makeRequest(oversizedPayload));
  assert.equal(tooLarge.status, 413);

  const unexpected = await createHarness().post(makeRequest({ ...validPayload, status: "NEW" }));
  assert.equal(unexpected.status, 400);
  assert.equal((await responseJson(unexpected)).code, "UNEXPECTED_FIELDS");
});

test("body deadlines return promptly when cancelling a slow or oversized stream stalls", async () => {
  const headers = new Headers({
    "content-type": "application/json",
    origin: "https://golden.example",
    "sec-fetch-site": "same-origin",
    "cf-connecting-ip": "198.51.100.7",
    "idempotency-key": randomUUID()
  });
  const stalled = new ReadableStream<Uint8Array>({
    pull: () => new Promise<void>(() => undefined),
    cancel: () => new Promise<void>(() => undefined)
  });
  const slowRequest = new Request("https://golden.example/api/contact", {
    method: "POST",
    headers,
    body: stalled,
    duplex: "half"
  } as RequestInit);
  const slowStartedAt = Date.now();
  const slowResponse = await createHarness().post(slowRequest);
  assert.equal(slowResponse.status, 408);
  assert.ok(Date.now() - slowStartedAt < 1_000);

  const oversized = new ReadableStream<Uint8Array>({
    start: (controller) => controller.enqueue(new Uint8Array(CONTACT_REQUEST_MAX_BYTES + 1)),
    pull: () => new Promise<void>(() => undefined),
    cancel: () => new Promise<void>(() => undefined)
  });
  const oversizedRequest = new Request("https://golden.example/api/contact", {
    method: "POST",
    headers: new Headers({ ...Object.fromEntries(headers.entries()), "idempotency-key": randomUUID() }),
    body: oversized,
    duplex: "half"
  } as RequestInit);
  const oversizedStartedAt = Date.now();
  const oversizedResponse = await createHarness().post(oversizedRequest);
  assert.equal(oversizedResponse.status, 413);
  assert.ok(Date.now() - oversizedStartedAt < 1_000);
});

test("validates catalog values and rejects external origins and honeypot submissions", async () => {
  const invalidFields = await createHarness().post(makeRequest({ ...validPayload, reasonId: "made-up-topic" }));
  assert.equal(invalidFields.status, 422);
  assert.deepEqual((await responseJson(invalidFields)).fields, { reasonId: "Selecione como podemos ajudar." });

  const badOrigin = await createHarness().post(makeRequest(validPayload, randomUUID(), { origin: "https://evil.example" }));
  assert.equal(badOrigin.status, 403);

  const honeypot = await createHarness().post(makeRequest({ ...validPayload, honeypot: "filled by a bot" }));
  assert.equal(honeypot.status, 403);
});

test("committed idempotent replays bypass Turnstile and never persist duplicate records", async () => {
  const harness = createHarness();
  const key = randomUUID();
  assert.equal((await harness.post(makeRequest(validPayload, key))).status, 201);

  const replay = await harness.post(makeRequest({ ...validPayload, turnstileToken: "already-used-token" }, key));
  assert.equal(replay.status, 200);
  assert.equal(harness.counters.verify, 1);
  assert.equal(harness.counters.persist, 1);

  const conflict = await harness.post(makeRequest({ ...validPayload, name: "Outra Pessoa" }, key));
  assert.equal(conflict.status, 409);
  assert.equal(harness.counters.persist, 1);
});

test("simultaneous requests with the same key persist at most once", async () => {
  const harness = createHarness();
  const key = randomUUID();
  const [first, second] = await Promise.all([
    harness.post(makeRequest(validPayload, key)),
    harness.post(makeRequest(validPayload, key))
  ]);

  assert.deepEqual([first.status, second.status].sort(), [201, 503]);
  assert.equal(harness.counters.persist, 1);
});

test("requires Turnstile for new contacts and permits a fresh token after rejection", async () => {
  const harness = createHarness();
  const key = randomUUID();
  const missing = await harness.post(makeRequest({ ...validPayload, turnstileToken: "" }, key));
  assert.equal(missing.status, 403);
  assert.equal(harness.counters.persist, 0);

  const retried = await harness.post(makeRequest(validPayload, key));
  assert.equal(retried.status, 201);
});

test("rate limiting returns Retry-After and feature controls fail closed", async () => {
  const limited = createHarness();
  limited.setGlobalLimit({ allowed: false, retryAfter: 87 });
  const rateLimited = await limited.post(makeRequest());
  assert.equal(rateLimited.status, 429);
  assert.equal(rateLimited.headers.get("retry-after"), "87");
  assert.equal(limited.counters.verify, 0);
  assert.equal(limited.counters.globalAttemptLimits, 1);
  assert.equal(limited.counters.addressAttemptLimits, 0);
  assert.equal(limited.counters.addressReads, 0);

  const addressLimited = createHarness();
  addressLimited.setGlobalLimit({ allowed: true, retryAfter: 600 });
  addressLimited.setAddressLimit({ allowed: false, retryAfter: 87 });
  const addressResponse = await addressLimited.post(makeRequest());
  assert.equal(addressResponse.status, 429);
  assert.equal(addressResponse.headers.get("retry-after"), "87");
  assert.equal(addressLimited.counters.addressAttemptLimits, 1);
  assert.equal(addressLimited.counters.globalAttemptLimits, 1);
  assert.equal(addressLimited.counters.addressReads, 1);

  const disabled = createHarness();
  disabled.disable();
  assert.equal((await disabled.post(makeRequest())).status, 503);
  assert.equal(disabled.counters.attemptLimits, 0);

});

test("slow request bodies are cancelled after the body deadline", async () => {
  const harness = createHarness();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    pull() {
      return new Promise<void>(() => undefined);
    },
    cancel() {
      cancelled = true;
    }
  });
  const request = new Request("https://golden.example/api/contact", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "https://golden.example",
      "sec-fetch-site": "same-origin",
      "cf-connecting-ip": "198.51.100.7",
      "idempotency-key": randomUUID()
    },
    body,
    duplex: "half"
  } as RequestInit);

  const response = await harness.post(request);
  assert.equal(response.status, 408);
  assert.equal((await responseJson(response)).code, "REQUEST_TIMEOUT");
  assert.equal(cancelled, true);
  assert.equal(harness.counters.verify, 0);
});
