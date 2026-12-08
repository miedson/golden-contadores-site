import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { readContactEnvironment, isContactIntakeAvailable, type ContactEnvironment } from "../../config/contact-env";
import { getContactCapabilities } from "./contact-capabilities";
import { contactRequestInputSchema } from "./contact-request-schema";
import { fingerprintContactRequest } from "./contact-fingerprint";
import { contactRateLimitSubjectHash, isAllowedContactOrigin, trustedCloudflareClientAddress } from "./contact-security";
import { verifyContactTurnstile } from "./contact-turnstile";
import {
  CONTACT_GLOBAL_ATTEMPT_RATE_LIMIT,
  CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
  type ContactRateLimitScope
} from "./contact-rate-limit";
import type { ContactSubmissionClaim } from "./contact-request";

export const CONTACT_REQUEST_MAX_BYTES = 16 * 1024;
export const CONTACT_REQUEST_BODY_TIMEOUT_MS = 10_000;
const attemptRateLimit = 20;

const contactEnvelopeSchema = z.object({
  name: z.unknown().optional(),
  whatsapp: z.unknown().optional(),
  email: z.unknown().optional(),
  reasonId: z.unknown().optional(),
  notes: z.unknown().optional(),
  origin: z.unknown().optional(),
  serviceId: z.unknown().optional(),
  turnstileToken: z.string().max(2048).optional(),
  honeypot: z.string().max(256).optional().default("")
}).strict();

type RateLimitResult = { allowed: boolean; retryAfter: number };
export type ContactRouteLogger = (event: string, requestId: string, status: number, durationMs: number) => void;

export type ContactRouteDependencies = {
  readEnvironment: () => ContactEnvironment;
  capabilities: () => {
    notificationHandlerOperational: boolean;
    notificationChannelConfigured: boolean;
    privacyApproved: boolean;
  };
  getAddress: (request: Request) => string | null;
  hashAddress: (address: string, secret: string) => string;
  consumeRateLimit: (scope: ContactRateLimitScope, subjectHash: string, limit: number) => Promise<RateLimitResult>;
  fingerprint: (data: ReturnType<typeof contactRequestInputSchema.parse>, secret: string) => string;
  begin: (key: string, fingerprint: string, acceptedFingerprints: readonly string[]) => Promise<ContactSubmissionClaim>;
  release: (key: string, token: string) => Promise<void>;
  verifyTurnstile: (input: {
    token: string;
    secret: string;
    expectedHostname: string;
    contactKey: string;
    idempotencySecret: string;
  }) => Promise<{ ok: true } | { ok: false; reason: "rejected" | "unavailable" }>;
  persist: (data: unknown, key: string, fingerprint: string, token: string, subjectHash: string) => Promise<unknown>;
  logger: ContactRouteLogger;
  requestId: () => string;
};

function noStoreJson(status: number, body: unknown, requestId?: string, extraHeaders?: HeadersInit) {
  const headers = new Headers(extraHeaders);
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("X-Content-Type-Options", "nosniff");
  if (requestId) headers.set("X-Request-Id", requestId);
  return Response.json(body, { status, headers });
}

function unavailable(requestId: string) {
  return noStoreJson(503, {
    ok: false,
    code: "CONTACT_UNAVAILABLE",
    message: "Este canal está temporariamente indisponível. Fale com nossa equipe pelo WhatsApp."
  }, requestId);
}

function publicEnvironment(environment: ContactEnvironment, capabilities: {
  notificationHandlerOperational: boolean;
  notificationChannelConfigured: boolean;
  privacyApproved: boolean;
}) {
  if (!isContactIntakeAvailable(environment, capabilities)) return { available: false as const };
  if (environment.configured && environment.requested) {
    return { available: true as const, siteKey: environment.siteKey };
  }
  return { available: false as const };
}

export function getPublicContactConfiguration(
  environment = readContactEnvironment(),
  capabilities = getContactCapabilities()
) {
  return publicEnvironment(environment, capabilities);
}

function parseContentType(request: Request) {
  const value = request.headers.get("content-type");
  if (!value) return false;
  const [mediaType, ...parameters] = value.split(";").map((part) => part.trim().toLowerCase());
  return mediaType === "application/json" && parameters.every((parameter) => parameter === "charset=utf-8");
}

async function readLimitedJsonWithTimeout(request: Request, timeoutMs: number): Promise<
  | { ok: true; value: unknown }
  | { ok: false; reason: "too_large" | "too_slow" | "invalid" }
> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return { ok: false, reason: "invalid" };
    if (Number(contentLength) > CONTACT_REQUEST_MAX_BYTES) return { ok: false, reason: "too_large" };
  }
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, reason: "invalid" };

  const chunks: Uint8Array[] = [];
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timedOut = false;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(new Error("CONTACT_REQUEST_BODY_TIMEOUT"));
    }, timeoutMs);
  });
  try {
    while (true) {
      const next = await Promise.race([reader.read(), timeout]);
      if (next.done) break;
      total += next.value.byteLength;
      if (total > CONTACT_REQUEST_MAX_BYTES) {
        void reader.cancel().catch(() => undefined);
        return { ok: false, reason: "too_large" };
      }
      chunks.push(next.value);
    }
  } catch {
    if (timedOut) {
      void reader.cancel().catch(() => undefined);
      return { ok: false, reason: "too_slow" };
    }
    return { ok: false, reason: "invalid" };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
    try {
      reader.releaseLock();
    } catch {
      // Cancellation of a stalled request can leave the underlying stream settling.
    }
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}

function fieldsFromIssues(issues: Array<{ field: string; message: string }>) {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    if (["name", "whatsapp", "email", "reasonId", "notes", "serviceId", "origin"].includes(issue.field)) {
      fields[issue.field] ??= issue.message;
    }
  }
  return fields;
}

export function createContactPostHandler(
  dependencies: ContactRouteDependencies,
  requestBodyTimeoutMs = CONTACT_REQUEST_BODY_TIMEOUT_MS
) {
  return async function POST(request: Request) {
    const requestId = dependencies.requestId();
    const startedAt = Date.now();
    let logResult = "unavailable";
    let responseStatus = 503;
    const respond = (status: number, body: unknown, extraHeaders?: HeadersInit) => {
      responseStatus = status;
      return noStoreJson(status, body, requestId, extraHeaders);
    };

    const environment = dependencies.readEnvironment();
    const capabilities = dependencies.capabilities();
    const active = isContactIntakeAvailable(environment, capabilities);
    if (!active || !environment.requested || !environment.configured) {
      dependencies.logger("contact.unavailable", requestId, 503, Date.now() - startedAt);
      return unavailable(requestId);
    }

    if (!isAllowedContactOrigin(request, environment.allowedOrigins)) {
      logResult = "origin_rejected";
      dependencies.logger("contact.origin_rejected", requestId, 403, Date.now() - startedAt);
      return respond(403, { ok: false, code: "CONTACT_ORIGIN_REJECTED", message: "Não foi possível validar a origem desta solicitação." });
    }

    let globalAttemptLimit: RateLimitResult;
    try {
      globalAttemptLimit = await dependencies.consumeRateLimit(
        "attempt",
        CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
        CONTACT_GLOBAL_ATTEMPT_RATE_LIMIT
      );
    } catch {
      dependencies.logger("contact.rate_limit_unavailable", requestId, 503, Date.now() - startedAt);
      return unavailable(requestId);
    }
    if (!globalAttemptLimit.allowed) {
      logResult = "global_attempt_rate_limited";
      if (Math.random() < 0.1) dependencies.logger("contact.rate_limited", requestId, 429, Date.now() - startedAt);
      return respond(429, { ok: false, code: "RATE_LIMITED", message: "Muitas tentativas foram realizadas. Tente novamente mais tarde." }, {
        "Retry-After": String(globalAttemptLimit.retryAfter)
      });
    }

    const address = dependencies.getAddress(request);
    if (!address) {
      dependencies.logger("contact.proxy_identity_unavailable", requestId, 503, Date.now() - startedAt);
      return unavailable(requestId);
    }

    let subjectHash: string;
    try {
      subjectHash = dependencies.hashAddress(address, environment.rateLimitSecret);
      const attemptLimit = await dependencies.consumeRateLimit("attempt", subjectHash, attemptRateLimit);
      if (!attemptLimit.allowed) {
        logResult = "attempt_rate_limited";
        if (Math.random() < 0.1) dependencies.logger("contact.rate_limited", requestId, 429, Date.now() - startedAt);
        return respond(429, { ok: false, code: "RATE_LIMITED", message: "Muitas tentativas foram realizadas. Tente novamente mais tarde." }, {
          "Retry-After": String(attemptLimit.retryAfter)
        });
      }
    } catch {
      dependencies.logger("contact.rate_limit_unavailable", requestId, 503, Date.now() - startedAt);
      return unavailable(requestId);
    }

    if (!parseContentType(request)) {
      logResult = "unsupported_media_type";
      return respond(415, { ok: false, code: "UNSUPPORTED_MEDIA_TYPE", message: "Não foi possível processar esta solicitação." });
    }

    const body = await readLimitedJsonWithTimeout(request, requestBodyTimeoutMs);
    if (!body.ok) {
      if (body.reason === "too_large") {
        logResult = "payload_too_large";
        return respond(413, { ok: false, code: "PAYLOAD_TOO_LARGE", message: "A solicitação excede o tamanho permitido." });
      }
      if (body.reason === "too_slow") {
        logResult = "request_body_timeout";
        return respond(408, { ok: false, code: "REQUEST_TIMEOUT", message: "A solicitação demorou demais. Tente novamente." });
      }
      logResult = "invalid_json";
      return respond(400, { ok: false, code: "INVALID_REQUEST", message: "Confira os dados e tente novamente." });
    }

    if (body.value === null || typeof body.value !== "object" || Array.isArray(body.value)) {
      logResult = "invalid_shape";
      return respond(400, { ok: false, code: "INVALID_REQUEST", message: "Confira os dados e tente novamente." });
    }

    const envelope = contactEnvelopeSchema.safeParse(body.value);
    if (!envelope.success) {
      const hasUnexpectedKeys = envelope.error.issues.some((issue) => issue.code === "unrecognized_keys");
      logResult = hasUnexpectedKeys ? "unexpected_fields" : "invalid_shape";
      return respond(400, {
        ok: false,
        code: hasUnexpectedKeys ? "UNEXPECTED_FIELDS" : "INVALID_REQUEST",
        message: "Confira os dados e tente novamente."
      });
    }

    if (envelope.data.honeypot.trim()) {
      logResult = "honeypot_rejected";
      return respond(403, { ok: false, code: "CONTACT_REJECTED", message: "Não foi possível validar esta solicitação." });
    }

    const idempotencyKey = request.headers.get("idempotency-key")?.trim() ?? "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      logResult = "invalid_idempotency_key";
      return respond(400, { ok: false, code: "INVALID_IDEMPOTENCY_KEY", message: "Atualize a página e tente novamente." });
    }

    const { turnstileToken, honeypot: _honeypot, ...formData } = envelope.data;
    const parsedForm = contactRequestInputSchema.safeParse(formData);
    if (!parsedForm.success) {
      const issues = parsedForm.error.issues.map((issue) => ({
        field: issue.path.map(String).join("."),
        message: issue.message
      }));
      logResult = "validation_rejected";
      if (Math.random() < 0.1) dependencies.logger("contact.validation_rejected", requestId, 422, Date.now() - startedAt);
      return respond(422, {
        ok: false,
        code: "INVALID_CONTACT_FIELDS",
        message: "Revise os campos indicados.",
        fields: fieldsFromIssues(issues)
      });
    }

    const fingerprint = dependencies.fingerprint(parsedForm.data, environment.idempotencySecret);
    const acceptedFingerprints = [
      fingerprint,
      ...(environment.previousIdempotencySecret
        ? [dependencies.fingerprint(parsedForm.data, environment.previousIdempotencySecret)]
        : [])
    ];
    let claim: ContactSubmissionClaim;
    try {
      claim = await dependencies.begin(idempotencyKey, fingerprint, acceptedFingerprints);
    } catch {
      dependencies.logger("contact.idempotency_unavailable", requestId, 503, Date.now() - startedAt);
      return unavailable(requestId);
    }

    if (claim.state === "conflict") {
      logResult = "idempotency_conflict";
      dependencies.logger("contact.idempotency_conflict", requestId, 409, Date.now() - startedAt);
      return respond(409, { ok: false, code: "IDEMPOTENCY_CONFLICT", message: "Esta tentativa já está associada a outros dados. Revise os campos e tente novamente." });
    }

    if (claim.state === "committed") {
      logResult = "idempotent_replay";
      dependencies.logger("contact.idempotent_replay", requestId, 200, Date.now() - startedAt);
      return respond(200, { ok: true, code: "CONTACT_RECEIVED", message: "Recebemos sua solicitação! Nossa equipe entrará em contato com você em breve." });
    }

    if (claim.state === "busy") {
      logResult = "submission_in_progress";
      return respond(503, { ok: false, code: "CONTACT_SUBMISSION_IN_PROGRESS", message: "Sua solicitação está sendo processada. Tente novamente em instantes." }, {
        "Retry-After": String(claim.retryAfter)
      });
    }

    let persisted = false;
    try {
      if (!turnstileToken) {
        logResult = "challenge_missing";
        return respond(403, { ok: false, code: "CHALLENGE_REQUIRED", message: "Conclua a verificação de segurança para continuar." });
      }

      const origin = new URL(request.headers.get("origin")!).origin;
      const challenge = await dependencies.verifyTurnstile({
        token: turnstileToken,
        secret: environment.secretKey,
        expectedHostname: new URL(origin).hostname,
        contactKey: idempotencyKey,
        idempotencySecret: environment.idempotencySecret
      });
      if (!challenge.ok) {
        logResult = challenge.reason === "rejected" ? "challenge_rejected" : "challenge_unavailable";
        dependencies.logger(
          challenge.reason === "rejected" ? "contact.challenge_rejected" : "contact.challenge_unavailable",
          requestId,
          challenge.reason === "rejected" ? 403 : 503,
          Date.now() - startedAt
        );
        return challenge.reason === "rejected"
          ? respond(403, { ok: false, code: "CHALLENGE_REJECTED", message: "Não foi possível concluir a verificação. Tente novamente ou fale com nossa equipe pelo WhatsApp." })
          : unavailable(requestId);
      }

      await dependencies.persist(formData, idempotencyKey, claim.fingerprint, claim.token, subjectHash);
      persisted = true;
      logResult = "registered";
      dependencies.logger("contact.registered", requestId, 201, Date.now() - startedAt);
      return respond(201, { ok: true, code: "CONTACT_RECEIVED", message: "Recebemos sua solicitação! Nossa equipe entrará em contato com você em breve." });
    } catch (error) {
      const {
        ContactRequestIdempotencyConflictError,
        ContactSubmissionClaimLostError,
        ContactRequestRateLimitError
      } = await import("./contact-request");
      if (error instanceof ContactRequestIdempotencyConflictError) {
        logResult = "idempotency_conflict";
        dependencies.logger("contact.idempotency_conflict", requestId, 409, Date.now() - startedAt);
        return respond(409, { ok: false, code: "IDEMPOTENCY_CONFLICT", message: "Esta tentativa já está associada a outros dados. Revise os campos e tente novamente." });
      }
      if (error instanceof ContactSubmissionClaimLostError) {
        logResult = "claim_expired";
        return respond(503, { ok: false, code: "CONTACT_SUBMISSION_IN_PROGRESS", message: "Sua solicitação está sendo processada. Tente novamente em instantes." }, { "Retry-After": "1" });
      }
      if (error instanceof ContactRequestRateLimitError) {
        logResult = "submission_rate_limited";
        if (Math.random() < 0.1) dependencies.logger("contact.rate_limited", requestId, 429, Date.now() - startedAt);
        return respond(429, { ok: false, code: "RATE_LIMITED", message: "Muitas solicitações foram realizadas. Tente novamente mais tarde." }, {
          "Retry-After": String(error.retryAfter)
        });
      }
      logResult = "persistence_unavailable";
      dependencies.logger("contact.persistence_unavailable", requestId, 503, Date.now() - startedAt);
      return unavailable(requestId);
    } finally {
      if (!persisted) await dependencies.release(idempotencyKey, claim.token);
      if (responseStatus === 503 && logResult === "unavailable") {
        dependencies.logger("contact.request_unavailable", requestId, responseStatus, Date.now() - startedAt);
      }
    }
  };
}

export function createDefaultContactPostHandler() {
  const dependencies: ContactRouteDependencies = {
    readEnvironment: () => readContactEnvironment(),
    capabilities: () => getContactCapabilities(),
    getAddress: (request) => trustedCloudflareClientAddress(request.headers),
    hashAddress: contactRateLimitSubjectHash,
    consumeRateLimit: async (scope, subjectHash, limit) => {
      const { consumeContactRateLimit } = await import("./contact-rate-limit");
      return consumeContactRateLimit(scope, subjectHash, limit);
    },
    fingerprint: fingerprintContactRequest,
    begin: async (key, fingerprint, acceptedFingerprints) => {
      const { beginContactSubmission } = await import("./contact-request");
      return beginContactSubmission(key, fingerprint, acceptedFingerprints);
    },
    release: async (key, token) => {
      const { releaseContactSubmissionClaim } = await import("./contact-request");
      await releaseContactSubmissionClaim(key, token);
    },
    verifyTurnstile: async (input) => verifyContactTurnstile(input),
    persist: async (data, key, fingerprint, token, subjectHash) => {
      const { createContactRequest } = await import("./contact-request");
      return createContactRequest(data, key, fingerprint, token, subjectHash);
    },
    logger: (event, requestId, status, durationMs) => {
      console.info(JSON.stringify({ event, requestId, status, durationMs }));
    },
    requestId: randomUUID
  };
  return createContactPostHandler(dependencies);
}
