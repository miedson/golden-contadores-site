import { createHmac } from "node:crypto";
import { Buffer } from "node:buffer";

const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_ACTION = "contact_request";
const MAX_SITEVERIFY_RESPONSE_BYTES = 16 * 1024;

type SiteverifyResponse = {
  success?: unknown;
  hostname?: unknown;
  action?: unknown;
  challenge_ts?: unknown;
};

export type TurnstileResult = { ok: true } | { ok: false; reason: "rejected" | "unavailable" };

export function siteverifyIdempotencyKey(contactKey: string, token: string, secret: string) {
  const digest = createHmac("sha256", secret)
    .update("golden-contact-siteverify-v1\0")
    .update(contactKey)
    .update("\0")
    .update(token)
    .digest()
    .subarray(0, 16);
  digest[6] = (digest[6]! & 0x0f) | 0x50;
  digest[8] = (digest[8]! & 0x3f) | 0x80;
  const hex = digest.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function readBoundedJson(response: Response): Promise<SiteverifyResponse | null> {
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_SITEVERIFY_RESPONSE_BYTES) return null;
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      total += result.value.byteLength;
      if (total > MAX_SITEVERIFY_RESPONSE_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(result.value);
    }
  } finally {
    reader.releaseLock();
  }

  try {
    const text = new TextDecoder().decode(Buffer.concat(chunks));
    const parsed: unknown = JSON.parse(text);
    return parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed as SiteverifyResponse
      : null;
  } catch {
    return null;
  }
}

export async function verifyContactTurnstile(input: {
  token: string;
  secret: string;
  expectedHostname: string;
  contactKey: string;
  idempotencySecret?: string;
  now?: number;
  fetcher?: typeof fetch;
}): Promise<TurnstileResult> {
  const fetcher = input.fetcher ?? fetch;
  const body = new URLSearchParams({
    secret: input.secret,
    response: input.token,
    idempotency_key: siteverifyIdempotencyKey(input.contactKey, input.token, input.idempotencySecret ?? input.secret)
  });

  let response: Response;
  try {
    response = await fetcher(SITEVERIFY_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
      redirect: "error"
    });
  } catch {
    return { ok: false, reason: "unavailable" };
  }

  if (!response.ok) return { ok: false, reason: "unavailable" };
  const result = await readBoundedJson(response);
  if (!result) return { ok: false, reason: "unavailable" };
  if (result.success !== true || result.hostname !== input.expectedHostname || result.action !== TURNSTILE_ACTION) {
    return { ok: false, reason: "rejected" };
  }

  const challengeTimestamp = typeof result.challenge_ts === "string" ? Date.parse(result.challenge_ts) : Number.NaN;
  const now = input.now ?? Date.now();
  const age = now - challengeTimestamp;
  if (!Number.isFinite(challengeTimestamp) || age < -30_000 || age > 5 * 60_000) {
    return { ok: false, reason: "rejected" };
  }

  return { ok: true };
}
