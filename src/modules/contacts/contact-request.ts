import "server-only";
import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { getPrismaClient } from "../../database/prisma";
import {
  enqueueJobInTransaction,
  jobIdempotencyKeySchema,
  JobIdempotencyConflictError
} from "../jobs/job-persistence";
import { contactFingerprintsMatch } from "./contact-fingerprint";
import {
  consumeContactRateLimit,
  CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
  CONTACT_GLOBAL_SUBMISSION_RATE_LIMIT,
  CONTACT_SUBMISSION_RATE_LIMIT
} from "./contact-rate-limit";
import {
  contactRequestInputSchema,
  type NormalizedContactRequest
} from "./contact-request-schema";

type ContactSubmissionWriter = Pick<PrismaClient, "$queryRaw" | "$transaction">;
type ContactSubmissionTransaction = Prisma.TransactionClient;
const submissionKeySchema = zodUuidSchema();
const fingerprintSchema = /^[0-9a-f]{64}$/;
const claimLifetimeSeconds = 30;
const submissionRetentionDays = 7;

function zodUuidSchema() {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
}

export class ContactRequestValidationError extends Error {
  readonly issues: Array<{ field: string; message: string }>;

  constructor(issues: Array<{ field: string; message: string }>) {
    super("Os dados da solicitação de contato são inválidos.");
    this.name = "ContactRequestValidationError";
    this.issues = issues;
  }
}

export class ContactRequestPersistenceError extends Error {
  constructor() {
    super("Não foi possível registrar a solicitação de contato.");
    this.name = "ContactRequestPersistenceError";
  }
}

export class ContactRequestIdempotencyConflictError extends Error {
  constructor() {
    super("A solicitação já foi registrada com uma chave incompatível.");
    this.name = "ContactRequestIdempotencyConflictError";
  }
}

export class ContactSubmissionClaimLostError extends Error {
  constructor() {
    super("A reserva da solicitação não está mais ativa.");
    this.name = "ContactSubmissionClaimLostError";
  }
}

export class ContactRequestRateLimitError extends Error {
  constructor(readonly retryAfter: number) {
    super("O limite de novas solicitações foi atingido.");
    this.name = "ContactRequestRateLimitError";
  }
}

export type ContactSubmissionClaim =
  | { state: "claimed"; token: string; fingerprint: string }
  | { state: "committed" }
  | { state: "busy"; retryAfter: number }
  | { state: "conflict" };

export async function beginContactSubmission(
  idempotencyKey: string,
  fingerprint: string,
  acceptedFingerprints: readonly string[] = [fingerprint],
  writer: ContactSubmissionWriter = getPrismaClient()
): Promise<ContactSubmissionClaim> {
  if (
    !submissionKeySchema.test(idempotencyKey) ||
    !fingerprintSchema.test(fingerprint) ||
    acceptedFingerprints.length === 0 ||
    acceptedFingerprints.some((candidate) => !fingerprintSchema.test(candidate))
  ) {
    throw new ContactRequestValidationError([{
      field: "idempotencyKey",
      message: "A chave de idempotência da solicitação é inválida."
    }]);
  }

  const claimToken = randomUUID();
  try {
    return await writer.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ deleted: number }>>`
        WITH expired AS (
          SELECT idempotency_key
          FROM public.contact_request_submissions
          WHERE expires_at < clock_timestamp()
          ORDER BY expires_at
          LIMIT 100
          FOR UPDATE SKIP LOCKED
        ), deleted AS (
          DELETE FROM public.contact_request_submissions AS submissions
          USING expired
          WHERE submissions.idempotency_key = expired.idempotency_key
            AND submissions.expires_at < clock_timestamp()
          RETURNING 1
        )
        SELECT count(*)::int AS deleted FROM deleted
      `;

      const claimed = await transaction.$queryRaw<Array<{ status: string }>>`
        INSERT INTO public.contact_request_submissions (
          idempotency_key, fingerprint, status, claim_token, lease_expires_at, expires_at
        )
        VALUES (
          ${idempotencyKey}::uuid,
          ${fingerprint},
          'VERIFYING'::public.contact_submission_status,
          ${claimToken}::uuid,
          clock_timestamp() + (${claimLifetimeSeconds} * INTERVAL '1 second'),
          clock_timestamp() + (${submissionRetentionDays} * INTERVAL '1 day')
        )
        ON CONFLICT (idempotency_key) DO UPDATE SET
          fingerprint = EXCLUDED.fingerprint,
          status = 'VERIFYING'::public.contact_submission_status,
          claim_token = EXCLUDED.claim_token,
          lease_expires_at = EXCLUDED.lease_expires_at,
          contact_request_id = NULL,
          created_at = clock_timestamp(),
          expires_at = EXCLUDED.expires_at,
          updated_at = clock_timestamp()
        WHERE contact_request_submissions.expires_at <= clock_timestamp()
          OR (
            contact_request_submissions.status = 'VERIFYING'
            AND contact_request_submissions.lease_expires_at <= clock_timestamp()
            AND contact_request_submissions.fingerprint = ANY(${[...acceptedFingerprints]}::text[])
          )
        RETURNING status::text AS status
      `;

      if (claimed[0]) return { state: "claimed", token: claimToken, fingerprint };

      const existing = await transaction.$queryRaw<Array<{
        fingerprint: string;
        status: string;
        retryAfter: number | null;
      }>>`
        SELECT
          fingerprint,
          status::text AS status,
          CASE WHEN status = 'VERIFYING'
            THEN GREATEST(1, CEIL(EXTRACT(EPOCH FROM (lease_expires_at - clock_timestamp()))))::int
            ELSE NULL
          END AS "retryAfter"
        FROM public.contact_request_submissions
        WHERE idempotency_key = ${idempotencyKey}::uuid
        LIMIT 1
      `;
      const row = existing[0];
      if (!row) throw new ContactRequestPersistenceError();
      if (!acceptedFingerprints.some((candidate) => contactFingerprintsMatch(row.fingerprint, candidate))) {
        return { state: "conflict" };
      }
      if (row.status === "COMMITTED") return { state: "committed" };
      return { state: "busy", retryAfter: Math.max(1, row.retryAfter ?? 1) };
    });
  } catch (error) {
    if (error instanceof ContactRequestPersistenceError) throw error;
    throw new ContactRequestPersistenceError();
  }
}

export async function releaseContactSubmissionClaim(
  idempotencyKey: string,
  claimToken: string,
  writer: ContactSubmissionWriter = getPrismaClient()
) {
  try {
    await writer.$queryRaw<Array<{ idempotencyKey: string }>>`
      DELETE FROM public.contact_request_submissions
      WHERE idempotency_key = ${idempotencyKey}::uuid
        AND claim_token = ${claimToken}::uuid
        AND status = 'VERIFYING'
      RETURNING idempotency_key::text AS "idempotencyKey"
    `;
  } catch {
    // An abandoned claim expires after 30 seconds and can then be taken over.
  }
}

export async function createContactRequest(
  input: unknown,
  idempotencyKey: string,
  fingerprint: string,
  claimToken: string,
  subjectHash: string,
  writer: ContactSubmissionWriter = getPrismaClient()
) {
  const parsed = contactRequestInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ContactRequestValidationError(parsed.error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message
    })));
  }

  if (
    !submissionKeySchema.test(idempotencyKey) ||
    !fingerprintSchema.test(fingerprint) ||
    !submissionKeySchema.test(claimToken) ||
    !fingerprintSchema.test(subjectHash)
  ) {
    throw new ContactRequestValidationError([{
      field: "idempotencyKey",
      message: "A chave de idempotência da solicitação é inválida."
    }]);
  }

  const jobKeyResult = jobIdempotencyKeySchema.safeParse(claimToken);
  if (!jobKeyResult.success) throw new ContactRequestValidationError([]);
  const normalized: NormalizedContactRequest = parsed.data;

  try {
    return await writer.$transaction(async (transaction: ContactSubmissionTransaction) => {
      const globalRateLimit = await consumeContactRateLimit(
        "global",
        CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
        CONTACT_GLOBAL_SUBMISSION_RATE_LIMIT,
        transaction
      );
      if (!globalRateLimit.allowed) throw new ContactRequestRateLimitError(globalRateLimit.retryAfter);

      const rateLimit = await consumeContactRateLimit(
        "submission",
        subjectHash,
        CONTACT_SUBMISSION_RATE_LIMIT,
        transaction
      );
      if (!rateLimit.allowed) throw new ContactRequestRateLimitError(rateLimit.retryAfter);

      const backlog = await transaction.$queryRaw<Array<{ pending: number }>>`
        SELECT count(*)::int AS pending
        FROM public.jobs
        WHERE job_type = 'CONTACT_NOTIFICATION'::public.job_type
          AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
      `;
      if ((backlog[0]?.pending ?? 0) >= 10_000) throw new ContactRequestPersistenceError();

      const rows = await transaction.$queryRaw<Array<{ id: string }>>`
        INSERT INTO public.contact_requests
          (name, whatsapp, email, subject, message, source, service)
        VALUES (
          ${normalized.name},
          ${normalized.whatsapp},
          ${normalized.email},
          ${normalized.subject},
          ${normalized.message},
          ${normalized.source},
          ${normalized.service}
        )
        RETURNING id::text AS id
      `;

      if (!rows[0]) throw new ContactRequestPersistenceError();

      const job = await enqueueJobInTransaction(transaction, {
        type: "CONTACT_NOTIFICATION",
        payload: { contactRequestId: rows[0].id },
        idempotencyKey: jobKeyResult.data
      });

      const confirmed = await transaction.$queryRaw<Array<{ idempotencyKey: string }>>`
        UPDATE public.contact_request_submissions
        SET
          status = 'COMMITTED'::public.contact_submission_status,
          claim_token = NULL,
          lease_expires_at = NULL,
          contact_request_id = ${rows[0].id}::uuid,
          updated_at = clock_timestamp()
        WHERE idempotency_key = ${idempotencyKey}::uuid
          AND fingerprint = ${fingerprint}
          AND status = 'VERIFYING'::public.contact_submission_status
          AND claim_token = ${claimToken}::uuid
          AND lease_expires_at > clock_timestamp()
        RETURNING idempotency_key::text AS "idempotencyKey"
      `;
      if (!confirmed[0]) throw new ContactSubmissionClaimLostError();

      return { id: rows[0].id, jobId: job.id };
    });
  } catch (error) {
    if (error instanceof JobIdempotencyConflictError) throw new ContactRequestIdempotencyConflictError();
    if (error instanceof ContactRequestIdempotencyConflictError || error instanceof ContactSubmissionClaimLostError) {
      throw error;
    }
    if (error instanceof ContactRequestRateLimitError) throw error;
    throw new ContactRequestPersistenceError();
  }
}
