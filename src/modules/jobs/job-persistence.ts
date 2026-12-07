import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import { z } from "zod";
import {
  canonicalJson,
  jobRegistry,
  type JobType
} from "./job-contract";

export const jobIdempotencyKeySchema = z.string()
  .min(16)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/);

export class JobIdempotencyConflictError extends Error {
  constructor() {
    super("A chave de idempotência já foi usada por outra tarefa.");
    this.name = "JobIdempotencyConflictError";
  }
}

export class JobPersistenceError extends Error {
  constructor() {
    super("Não foi possível registrar a tarefa.");
    this.name = "JobPersistenceError";
  }
}

type PersistedJobStatus = "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED";

export type EnqueueJobResult = {
  id: string;
  status: PersistedJobStatus;
  created: boolean;
};

type JobRow = {
  id: string;
  jobType: string;
  payload: unknown;
  contactRequestId: string;
  status: PersistedJobStatus;
};

export type EnqueueJobInput = {
  type: JobType;
  payload: unknown;
  idempotencyKey: string;
};

export async function enqueueJobInTransaction(
  transaction: Prisma.TransactionClient,
  input: EnqueueJobInput
): Promise<EnqueueJobResult> {
  const keyResult = jobIdempotencyKeySchema.safeParse(input.idempotencyKey);
  if (!keyResult.success) throw new JobPersistenceError();

  const definition = jobRegistry[input.type];
  const payloadResult = definition.payloadSchema.safeParse(input.payload);
  if (!payloadResult.success) throw new JobPersistenceError();

  const payload = payloadResult.data as { contactRequestId: string };
  const serializedPayload = JSON.stringify(payload);
  const inserted = await transaction.$queryRaw<JobRow[]>`
    INSERT INTO public.jobs (
      job_type,
      payload,
      contact_request_id,
      idempotency_key,
      max_attempts,
      run_at,
      created_at,
      updated_at
    )
    VALUES (
      ${input.type}::public.job_type,
      ${serializedPayload}::jsonb,
      ${payload.contactRequestId}::uuid,
      ${keyResult.data},
      ${definition.maxAttempts},
      clock_timestamp(),
      clock_timestamp(),
      clock_timestamp()
    )
    ON CONFLICT (idempotency_key) DO NOTHING
    RETURNING
      id::text AS id,
      job_type::text AS "jobType",
      payload,
      contact_request_id::text AS "contactRequestId",
      status::text AS status
  `;

  if (inserted[0]) {
    await transaction.$queryRaw<Array<{ notified: number }>>`
      SELECT 1 AS notified
      FROM (SELECT pg_notify('golden_website_jobs', '')) AS notification
    `;

    return { id: inserted[0].id, status: inserted[0].status, created: true };
  }

  const existingRows = await transaction.$queryRaw<JobRow[]>`
    SELECT
      id::text AS id,
      job_type::text AS "jobType",
      payload,
      contact_request_id::text AS "contactRequestId",
      status::text AS status
    FROM public.jobs
    WHERE idempotency_key = ${keyResult.data}
    LIMIT 1
  `;
  const existing = existingRows[0];

  if (!existing) throw new JobPersistenceError();

  const existingPayload = definition.payloadSchema.safeParse(existing.payload);
  if (
    existing.jobType !== input.type
    || !existingPayload.success
    || canonicalJson(existingPayload.data) !== canonicalJson(payload)
    || existing.contactRequestId !== payload.contactRequestId
  ) {
    throw new JobIdempotencyConflictError();
  }

  return { id: existing.id, status: existing.status, created: false };
}

export async function enqueueJob(client: PrismaClient, input: EnqueueJobInput) {
  return client.$transaction((transaction) => enqueueJobInTransaction(transaction, input));
}
