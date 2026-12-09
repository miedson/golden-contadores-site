import { Prisma, type PrismaClient } from "../generated/prisma/client";
import { jobTypes, type JobRegistry, type JobType } from "../modules/jobs/job-contract";

export type ClaimedJob = {
  id: string;
  jobType: JobType;
  payload: unknown;
  contactRequestId: string | null;
  attempts: number;
  maxAttempts: number;
  lockedBy: string;
  lockToken: string;
};

export type RecoveredJob = {
  id: string;
  jobType: JobType;
  attempts: number;
  maxAttempts: number;
  status: "PENDING" | "FAILED";
};

type ClaimedJobRow = Omit<ClaimedJob, "jobType"> & { jobType: string };
type RecoveredJobRow = Omit<RecoveredJob, "jobType"> & { jobType: string };
type PersistedStatusRow = { status: "PENDING" | "FAILED" };

function enabledTypes(registry: JobRegistry) {
  return jobTypes.filter((type) => registry[type].enabled && registry[type].handler !== null);
}

function typePredicate(types: readonly JobType[]) {
  if (!types.length) return Prisma.sql`FALSE`;
  return Prisma.sql`job_type::text IN (${Prisma.join(types)})`;
}

export async function claimJobs(
  prisma: PrismaClient,
  input: {
    workerId: string;
    capacity: number;
    leaseDurationMs: number;
    maxAttempts: number;
    registry: JobRegistry;
  }
) {
  if (input.capacity < 1) return { jobs: [] as ClaimedJob[], recovered: [] as RecoveredJob[] };

  const types = enabledTypes(input.registry);
  const supportedType = typePredicate(types);

  return prisma.$transaction(async (transaction) => {
    const recoveredRows = await transaction.$queryRaw<RecoveredJobRow[]>`
      WITH expired AS (
        SELECT id
        FROM public.jobs
        WHERE status = 'PROCESSING'::public.job_status
          AND locked_until <= clock_timestamp()
        ORDER BY locked_until ASC, id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${input.capacity}
      )
      UPDATE public.jobs AS job
      SET
        status = CASE
          WHEN job.attempts >= LEAST(job.max_attempts, ${input.maxAttempts})
            THEN 'FAILED'::public.job_status
          ELSE 'PENDING'::public.job_status
        END,
        run_at = CASE
          WHEN job.attempts >= LEAST(job.max_attempts, ${input.maxAttempts})
            THEN job.run_at
          ELSE clock_timestamp()
        END,
        locked_at = NULL,
        locked_until = NULL,
        locked_by = NULL,
        lock_token = NULL,
        last_error_code = 'LEASE_EXPIRED',
        last_error_message = 'A reserva expirou antes de a tarefa terminar.',
        failed_at = CASE
          WHEN job.attempts >= LEAST(job.max_attempts, ${input.maxAttempts})
            THEN clock_timestamp()
          ELSE NULL
        END,
        updated_at = clock_timestamp()
      FROM expired
      WHERE job.id = expired.id
      RETURNING
        job.id::text AS id,
        job.job_type::text AS "jobType",
        job.attempts AS attempts,
        job.max_attempts AS "maxAttempts",
        job.status::text AS status
    `;

    const terminalContactJobs = recoveredRows.filter(
      (job) => job.jobType === "CONTACT_NOTIFICATION" && job.status === "FAILED"
    );
    if (terminalContactJobs.length > 0) {
      await transaction.$executeRaw(Prisma.sql`
        WITH terminal_deliveries AS MATERIALIZED (
          SELECT delivery.id
          FROM public.email_deliveries AS delivery
          JOIN public.jobs AS job ON job.id = delivery.job_id
          WHERE job.id IN (${Prisma.join(terminalContactJobs.map((job) => Prisma.sql`${job.id}::uuid`))})
            AND job.job_type = 'CONTACT_NOTIFICATION'::public.job_type
            AND job.status = 'FAILED'::public.job_status
            AND delivery.status = 'PROCESSING'::public.email_delivery_status
          FOR UPDATE OF delivery
        ), active_attempts AS MATERIALIZED (
          SELECT
            attempt.id,
            attempt.delivery_id,
            attempt.quota_reservation_id,
            attempt.status = 'STARTED'::public.email_attempt_status AS transmission_started
          FROM public.email_delivery_attempts AS attempt
          JOIN terminal_deliveries AS delivery ON delivery.id = attempt.delivery_id
          WHERE attempt.status IN (
            'RESERVED'::public.email_attempt_status,
            'STARTED'::public.email_attempt_status
          )
          FOR UPDATE OF attempt
        ), finalized_attempts AS (
          UPDATE public.email_delivery_attempts AS attempt
          SET status = CASE
                WHEN active.transmission_started THEN 'INDETERMINATE'::public.email_attempt_status
                ELSE 'REJECTED'::public.email_attempt_status
              END,
              result_class = CASE
                WHEN active.transmission_started THEN 'worker_lease_expired_after_send_start'
                ELSE 'worker_lease_expired_before_send'
              END,
              error_code = 'JOB_LEASE_EXPIRED',
              started_at = CASE
                WHEN active.transmission_started THEN COALESCE(attempt.started_at, attempt.created_at)
                ELSE attempt.started_at
              END,
              completed_at = clock_timestamp()
          FROM active_attempts AS active
          WHERE attempt.id = active.id
          RETURNING attempt.delivery_id, attempt.quota_reservation_id, attempt.status
        ), finalized_reservations AS (
          UPDATE public.email_quota_reservations AS reservation
          SET status = CASE
                WHEN finalized.status = 'INDETERMINATE'::public.email_attempt_status
                  THEN 'INDETERMINATE'::public.email_quota_reservation_status
                ELSE 'RELEASED'::public.email_quota_reservation_status
              END,
              updated_at = clock_timestamp()
          FROM finalized_attempts AS finalized
          WHERE reservation.id = finalized.quota_reservation_id
          RETURNING reservation.id
        )
        UPDATE public.email_deliveries AS delivery
        SET status = CASE
              WHEN EXISTS (
                SELECT 1 FROM finalized_attempts AS finalized
                WHERE finalized.delivery_id = delivery.id
                  AND finalized.status = 'INDETERMINATE'::public.email_attempt_status
              ) THEN 'INDETERMINATE'::public.email_delivery_status
              ELSE 'FAILED'::public.email_delivery_status
            END,
            reconciliation_at = CASE
              WHEN EXISTS (
                SELECT 1 FROM finalized_attempts AS finalized
                WHERE finalized.delivery_id = delivery.id
                  AND finalized.status = 'INDETERMINATE'::public.email_attempt_status
              ) THEN clock_timestamp()
              ELSE NULL
            END,
            last_error_code = 'JOB_LEASE_EXPIRED',
            failed_at = CASE
              WHEN EXISTS (
                SELECT 1 FROM finalized_attempts AS finalized
                WHERE finalized.delivery_id = delivery.id
                  AND finalized.status = 'INDETERMINATE'::public.email_attempt_status
              ) THEN NULL
              ELSE clock_timestamp()
            END,
            updated_at = clock_timestamp()
        FROM terminal_deliveries AS terminal
        CROSS JOIN (SELECT count(*) FROM finalized_reservations) AS reservation_guard
        WHERE delivery.id = terminal.id
      `);
    }

    const jobs = await transaction.$queryRaw<ClaimedJobRow[]>(Prisma.sql`
      WITH candidates AS (
        SELECT id
        FROM public.jobs
        WHERE status = 'PENDING'::public.job_status
          AND run_at <= clock_timestamp()
          AND attempts < LEAST(max_attempts, ${input.maxAttempts})
          AND ${supportedType}
        ORDER BY
          CASE WHEN job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type THEN 0 ELSE 1 END,
          run_at ASC,
          created_at ASC,
          id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${input.capacity}
      )
      UPDATE public.jobs AS job
      SET
        status = 'PROCESSING'::public.job_status,
        attempts = job.attempts + 1,
        locked_at = clock_timestamp(),
        locked_until = clock_timestamp() + (${input.leaseDurationMs} * INTERVAL '1 millisecond'),
        locked_by = ${input.workerId},
        lock_token = gen_random_uuid(),
        updated_at = clock_timestamp()
      FROM candidates
      WHERE job.id = candidates.id
      RETURNING
        job.id::text AS id,
        job.job_type::text AS "jobType",
        job.payload AS payload,
        job.contact_request_id::text AS "contactRequestId",
        job.attempts AS attempts,
        job.max_attempts AS "maxAttempts",
        job.locked_by AS "lockedBy",
        job.lock_token::text AS "lockToken"
    `);

    return {
      jobs: jobs.map((job) => ({ ...job, jobType: job.jobType as JobType })),
      recovered: recoveredRows.map((job) => ({ ...job, jobType: job.jobType as JobType }))
    };
  });
}

export async function renewLease(
  prisma: PrismaClient,
  job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">,
  leaseDurationMs: number
) {
  const updated = await prisma.$executeRaw`
    UPDATE public.jobs
    SET
      locked_until = clock_timestamp() + (${leaseDurationMs} * INTERVAL '1 millisecond'),
      updated_at = clock_timestamp()
    WHERE id = ${job.id}::uuid
      AND status = 'PROCESSING'::public.job_status
      AND locked_by = ${job.lockedBy}
      AND lock_token = ${job.lockToken}::uuid
      AND locked_until > clock_timestamp()
  `;

  return updated === 1;
}

export async function releaseUnstartedJob(
  prisma: PrismaClient,
  job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">
) {
  const updated = await prisma.$executeRaw`
    UPDATE public.jobs
    SET
      status = 'PENDING'::public.job_status,
      attempts = GREATEST(attempts - 1, 0),
      run_at = clock_timestamp(),
      locked_at = NULL,
      locked_until = NULL,
      locked_by = NULL,
      lock_token = NULL,
      updated_at = clock_timestamp()
    WHERE id = ${job.id}::uuid
      AND status = 'PROCESSING'::public.job_status
      AND locked_by = ${job.lockedBy}
      AND lock_token = ${job.lockToken}::uuid
      AND locked_until > clock_timestamp()
  `;

  return updated === 1;
}

export async function completeJob(
  prisma: PrismaClient,
  job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">
) {
  const updated = await prisma.$executeRaw`
    UPDATE public.jobs
    SET
      status = 'COMPLETED'::public.job_status,
      locked_at = NULL,
      locked_until = NULL,
      locked_by = NULL,
      lock_token = NULL,
      last_error_code = NULL,
      last_error_message = NULL,
      completed_at = clock_timestamp(),
      failed_at = NULL,
      updated_at = clock_timestamp()
    WHERE id = ${job.id}::uuid
      AND status = 'PROCESSING'::public.job_status
      AND locked_by = ${job.lockedBy}
      AND lock_token = ${job.lockToken}::uuid
      AND locked_until > clock_timestamp()
  `;

  return updated === 1;
}

export async function deferJob(
  prisma: PrismaClient,
  job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">,
  runAt: Date,
  code: "WAITING_EMAIL_QUOTA" | "EMAIL_CHANNEL_DISABLED" | "EMAIL_PROVIDER_UNAVAILABLE" | "EMAIL_RECONCILIATION_REQUIRED" | "GOOGLE_RETRY"
) {
  const updated = await prisma.$executeRaw`
    UPDATE public.jobs
    SET
      status = 'PENDING'::public.job_status,
      attempts = GREATEST(attempts - 1, 0),
      run_at = GREATEST(${runAt}::timestamptz, clock_timestamp() + INTERVAL '1 second'),
      locked_at = NULL,
      locked_until = NULL,
      locked_by = NULL,
      lock_token = NULL,
      last_error_code = ${code},
      last_error_message = 'A tarefa aguarda disponibilidade ou reconciliação operacional.',
      completed_at = NULL,
      failed_at = NULL,
      updated_at = clock_timestamp()
    WHERE id = ${job.id}::uuid
      AND status = 'PROCESSING'::public.job_status
      AND locked_by = ${job.lockedBy}
      AND lock_token = ${job.lockToken}::uuid
      AND locked_until > clock_timestamp()
  `;

  return updated === 1;
}

export async function recordJobFailure(
  prisma: PrismaClient,
  job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken" | "attempts" | "maxAttempts">,
  failure: { kind: "transient" | "permanent" | "indeterminate"; code: string; message: string },
  retryDelayMs: number,
  maxAttempts: number
) {
  const retryable = failure.kind === "transient";
  const rows = await prisma.$queryRaw<PersistedStatusRow[]>`
    UPDATE public.jobs
    SET
      status = CASE
        WHEN ${retryable}
          AND attempts < LEAST(max_attempts, ${maxAttempts})
          THEN 'PENDING'::public.job_status
        ELSE 'FAILED'::public.job_status
      END,
      run_at = CASE
        WHEN ${retryable}
          AND attempts < LEAST(max_attempts, ${maxAttempts})
          THEN clock_timestamp() + (${retryDelayMs} * INTERVAL '1 millisecond')
        ELSE run_at
      END,
      locked_at = NULL,
      locked_until = NULL,
      locked_by = NULL,
      lock_token = NULL,
      last_error_code = ${failure.code},
      last_error_message = ${failure.message},
      completed_at = NULL,
      failed_at = CASE
        WHEN ${retryable}
          AND attempts < LEAST(max_attempts, ${maxAttempts})
          THEN NULL
        ELSE clock_timestamp()
      END,
      updated_at = clock_timestamp()
    WHERE id = ${job.id}::uuid
      AND status = 'PROCESSING'::public.job_status
      AND locked_by = ${job.lockedBy}
      AND lock_token = ${job.lockToken}::uuid
      AND locked_until > clock_timestamp()
    RETURNING status::text AS status
  `;

  return rows[0]?.status ?? null;
}

export async function nextEligibleDelayMs(
  prisma: PrismaClient,
  registry: JobRegistry,
  maxAttempts: number
) {
  const types = enabledTypes(registry);
  if (types.length === 0) return null;
  const supportedType = typePredicate(types);
  const rows = await prisma.$queryRaw<Array<{ delayMs: number | null }>>(Prisma.sql`
    SELECT CASE
      WHEN MIN(run_at) IS NULL THEN NULL
      ELSE GREATEST(
        0,
        CEIL(EXTRACT(EPOCH FROM (MIN(run_at) - clock_timestamp())) * 1000)
      )::integer
    END AS "delayMs"
    FROM public.jobs
    WHERE status = 'PENDING'::public.job_status
      AND attempts < LEAST(max_attempts, ${maxAttempts})
      AND ${supportedType}
  `);

  return rows[0]?.delayMs ?? null;
}
