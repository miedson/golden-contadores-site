import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client";
import type { GoogleReviewsEnvironment } from "../../config/google-reviews-env";
import type { GoogleReviewsSyncPayload } from "../jobs/job-contract";
import type { JobHandlerContext, JobHandlerResult } from "../jobs/job-contract";
import { createGoogleReviewsClient, GoogleReviewsApiError } from "./google-reviews-client";
import { workerLog } from "../../worker/logger";

export const GOOGLE_REVIEWS_ESTABLISHMENT_KEY = "golden-contadores";
const SNAPSHOT_TTL_MS = 29 * 24 * 60 * 60 * 1_000;
const MAX_ATTEMPTS_PER_CYCLE = 5;
const RETRY_BASE_MS = 5_000;
const RETRY_MAX_MS = 60_000;
const ABANDONED_REQUEST_WINDOW_MS = 20_000;
const FAILURE_COOLDOWN_MS = 24 * 60 * 60 * 1_000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1_000;

type ScheduleRow = {
  intervalHours: number;
  attemptsInCycle: number;
  nextAttemptAt: Date | null;
  activeJobLockToken: string | null;
};

function retryDelayMs(attempt: number, random: () => number) {
  const ceiling = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, attempt - 1));
  return Math.max(1_000, Math.floor(ceiling * (0.5 + random())));
}

function maxDate(left: Date, right: Date) {
  return left.getTime() >= right.getTime() ? left : right;
}

async function notifyJobQueue(transaction: Prisma.TransactionClient) {
  await transaction.$queryRaw<Array<{ notified: number }>>`
    SELECT 1 AS notified
    FROM (SELECT pg_notify('golden_website_jobs', '')) AS notification
  `;
}

async function ensureSchedule(client: PrismaClient, intervalHours: number) {
  await client.$executeRaw`
    INSERT INTO public.google_reviews_schedules (
      establishment_key, enabled, interval_hours, state, next_run_at, updated_at
    )
    SELECT
      ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY},
      TRUE,
      ${intervalHours},
      'IDLE',
      COALESCE(
        (
          SELECT fetched_at + (${intervalHours} * INTERVAL '1 hour')
          FROM public.google_reviews_snapshots
          WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
            AND expires_at > clock_timestamp()
          LIMIT 1
        ),
        clock_timestamp()
      ),
      clock_timestamp()
    ON CONFLICT (establishment_key) DO UPDATE SET
      enabled = TRUE,
      interval_hours = EXCLUDED.interval_hours,
      state = CASE
        WHEN public.google_reviews_schedules.state = 'DISABLED'
          AND public.google_reviews_schedules.current_cycle_id IS NULL THEN 'IDLE'
        ELSE public.google_reviews_schedules.state
      END,
      updated_at = clock_timestamp()
  `;
}

async function markDisabled(client: PrismaClient) {
  await client.$executeRaw`
    UPDATE public.google_reviews_schedules
    SET enabled = FALSE,
        state = CASE WHEN current_cycle_id IS NULL THEN 'DISABLED' ELSE state END,
        updated_at = clock_timestamp()
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
      AND (enabled = TRUE OR (current_cycle_id IS NULL AND state <> 'DISABLED'))
  `;
}

async function recoverTerminalCycle(client: PrismaClient) {
  await client.$executeRaw`
    WITH stalled AS (
      SELECT schedule.establishment_key
      FROM public.google_reviews_schedules AS schedule
      LEFT JOIN public.jobs AS job
        ON job.job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
       AND job.payload->>'establishmentKey' = schedule.establishment_key
       AND job.payload->>'cycleId' = schedule.current_cycle_id::text
      WHERE schedule.establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
        AND schedule.current_cycle_id IS NOT NULL
        AND (
          job.id IS NULL
          OR job.status IN ('FAILED'::public.job_status, 'COMPLETED'::public.job_status)
        )
      FOR UPDATE OF schedule SKIP LOCKED
    )
    UPDATE public.google_reviews_schedules AS schedule
    SET state = 'COOLDOWN',
        current_cycle_id = NULL,
        active_job_lock_token = NULL,
        next_attempt_at = NULL,
        attempts_in_cycle = 0,
        consecutive_failures = consecutive_failures + 1,
        last_error_code = COALESCE(schedule.last_error_code, 'GOOGLE_JOB_FAILED'),
        next_run_at = clock_timestamp() + (${FAILURE_COOLDOWN_MS} * INTERVAL '1 millisecond'),
        updated_at = clock_timestamp()
    FROM stalled
    WHERE schedule.establishment_key = stalled.establishment_key
    RETURNING schedule.establishment_key
  `;
}

async function enqueueDueCycle(client: PrismaClient) {
  const cycleId = randomUUID();
  const idempotencyKey = `google-reviews:${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}:${cycleId}`;

  return client.$transaction(async (transaction) => {
    const due = await transaction.$queryRaw<Array<{ establishmentKey: string }>>`
      SELECT establishment_key AS "establishmentKey"
      FROM public.google_reviews_schedules
      WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
        AND enabled = TRUE
        AND (
          next_run_at <= clock_timestamp()
          OR (
            state <> 'COOLDOWN'
            AND NOT EXISTS (
              SELECT 1 FROM public.google_reviews_snapshots AS snapshot
              WHERE snapshot.establishment_key = google_reviews_schedules.establishment_key
                AND snapshot.expires_at > clock_timestamp()
            )
          )
        )
        AND current_cycle_id IS NULL
      FOR UPDATE SKIP LOCKED
    `;
    if (!due.length) return false;

    const active = await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT id::text AS id
      FROM public.jobs
      WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
        AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
        AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
      LIMIT 1
    `;
    if (active.length) {
      await transaction.$executeRaw`
        UPDATE public.google_reviews_schedules
        SET state = 'QUEUED', updated_at = clock_timestamp()
        WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
      `;
      return false;
    }

    const payload = JSON.stringify({ establishmentKey: GOOGLE_REVIEWS_ESTABLISHMENT_KEY, cycleId });
    const inserted = await transaction.$queryRaw<Array<{ id: string }>>`
      INSERT INTO public.jobs (
        job_type, status, payload, contact_request_id, idempotency_key, max_attempts,
        run_at, created_at, updated_at
      )
      VALUES (
        'GOOGLE_REVIEWS_SYNC'::public.job_type,
        'PENDING'::public.job_status,
        ${payload}::jsonb,
        NULL,
        ${idempotencyKey},
        ${MAX_ATTEMPTS_PER_CYCLE},
        clock_timestamp(),
        clock_timestamp(),
        clock_timestamp()
      )
      ON CONFLICT DO NOTHING
      RETURNING id::text AS id
    `;
    if (!inserted.length) return false;

    await transaction.$executeRaw`
      UPDATE public.google_reviews_schedules
      SET state = 'QUEUED',
          current_cycle_id = ${cycleId}::uuid,
          active_job_lock_token = NULL,
          next_attempt_at = NULL,
          attempts_in_cycle = 0,
          updated_at = clock_timestamp()
      WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
    `;
    await notifyJobQueue(transaction);
    return true;
  });
}

export function createGoogleReviewsScheduleMonitor(input: {
  prisma: PrismaClient;
  config: GoogleReviewsEnvironment;
  now?: () => number;
}) {
  let lastCleanupAt = 0;
  const now = input.now ?? Date.now;

  return async () => {
    if (input.config.enabled) {
      await ensureSchedule(input.prisma, input.config.intervalHours);
      await recoverTerminalCycle(input.prisma);
      const created = await enqueueDueCycle(input.prisma);
      if (created) {
        const schedule = await input.prisma.googleReviewsSchedule.findUnique({
          where: { establishmentKey: GOOGLE_REVIEWS_ESTABLISHMENT_KEY },
          select: { nextRunAt: true }
        });
        workerLog("info", "google_reviews_sync_scheduled", {
          establishmentKey: GOOGLE_REVIEWS_ESTABLISHMENT_KEY,
          intervalHours: input.config.intervalHours,
          nextRunAt: schedule?.nextRunAt.toISOString() ?? null
        });
      }
    } else {
      await markDisabled(input.prisma);
    }

    if (now() - lastCleanupAt >= CLEANUP_INTERVAL_MS) {
      const result = await input.prisma.googleReviewsSnapshot.deleteMany({ where: { expiresAt: { lte: new Date(now()) } } });
      lastCleanupAt = now();
      if (result.count > 0) {
        workerLog("info", "google_reviews_expired_content_cleaned", {
          establishmentKey: GOOGLE_REVIEWS_ESTABLISHMENT_KEY,
          removedSnapshots: result.count
        });
      }
    }
  };
}

async function reserveAttempt(input: {
  prisma: PrismaClient;
  payload: GoogleReviewsSyncPayload;
  context: JobHandlerContext;
}) {
  const reserved = await input.prisma.$queryRaw<ScheduleRow[]>`
    UPDATE public.google_reviews_schedules AS schedule
    SET state = 'RUNNING',
        attempts_in_cycle = attempts_in_cycle + 1,
        active_job_lock_token = ${input.context.lockToken}::uuid,
        last_attempt_at = clock_timestamp(),
        next_attempt_at = clock_timestamp() + (${ABANDONED_REQUEST_WINDOW_MS} * INTERVAL '1 millisecond'),
        updated_at = clock_timestamp()
    WHERE establishment_key = ${input.payload.establishmentKey}
      AND enabled = TRUE
      AND current_cycle_id = ${input.payload.cycleId}::uuid
      AND attempts_in_cycle < ${MAX_ATTEMPTS_PER_CYCLE}
      AND (next_attempt_at IS NULL OR next_attempt_at <= clock_timestamp())
      AND EXISTS (
        SELECT 1 FROM public.jobs AS job
        WHERE job.id = ${input.context.jobId}::uuid
          AND job.status = 'PROCESSING'::public.job_status
          AND job.lock_token = ${input.context.lockToken}::uuid
          AND job.locked_until > clock_timestamp()
      )
    RETURNING
      interval_hours AS "intervalHours",
      attempts_in_cycle AS "attemptsInCycle",
      next_attempt_at AS "nextAttemptAt",
      active_job_lock_token::text AS "activeJobLockToken"
  `;
  if (reserved[0]) return { kind: "reserved" as const, schedule: reserved[0] };

  const status = await input.prisma.$queryRaw<Array<{
    enabled: boolean;
    currentCycleId: string | null;
    attemptsInCycle: number;
    nextAttemptAt: Date | null;
    activeJobLockToken: string | null;
    jobOwned: boolean;
  }>>`
    SELECT
      schedule.enabled,
      schedule.current_cycle_id::text AS "currentCycleId",
      schedule.attempts_in_cycle AS "attemptsInCycle",
      schedule.next_attempt_at AS "nextAttemptAt",
      schedule.active_job_lock_token::text AS "activeJobLockToken",
      EXISTS (
        SELECT 1 FROM public.jobs AS job
        WHERE job.id = ${input.context.jobId}::uuid
          AND job.status = 'PROCESSING'::public.job_status
          AND job.lock_token = ${input.context.lockToken}::uuid
          AND job.locked_until > clock_timestamp()
      ) AS "jobOwned"
    FROM public.google_reviews_schedules AS schedule
    WHERE schedule.establishment_key = ${input.payload.establishmentKey}
  `;
  const row = status[0];
  if (!row || !row.enabled || row.currentCycleId !== input.payload.cycleId || !row.jobOwned) {
    return { kind: "skip" as const };
  }
  if (row.nextAttemptAt && row.nextAttemptAt.getTime() > Date.now()) {
    return { kind: "defer" as const, runAt: row.nextAttemptAt };
  }
  if (row.attemptsInCycle >= MAX_ATTEMPTS_PER_CYCLE) {
    return { kind: "exhausted" as const };
  }
  return { kind: "skip" as const };
}

async function updateCycleFailure(input: {
  prisma: PrismaClient;
  payload: GoogleReviewsSyncPayload;
  context: JobHandlerContext;
  code: string;
  runAt: Date;
  final: boolean;
}) {
  const rows = input.final
    ? await input.prisma.$queryRaw<Array<{ updated: number }>>`
        WITH changed AS (
          UPDATE public.google_reviews_schedules
          SET state = 'COOLDOWN',
              current_cycle_id = NULL,
              active_job_lock_token = NULL,
              next_attempt_at = NULL,
              attempts_in_cycle = 0,
              consecutive_failures = consecutive_failures + 1,
              last_error_code = ${input.code},
              next_run_at = GREATEST(${input.runAt}, clock_timestamp() + (${FAILURE_COOLDOWN_MS} * INTERVAL '1 millisecond')),
              updated_at = clock_timestamp()
          WHERE establishment_key = ${input.payload.establishmentKey}
            AND current_cycle_id = ${input.payload.cycleId}::uuid
            AND active_job_lock_token = ${input.context.lockToken}::uuid
            AND EXISTS (
              SELECT 1 FROM public.jobs AS job
              WHERE job.id = ${input.context.jobId}::uuid
                AND job.status = 'PROCESSING'::public.job_status
                AND job.lock_token = ${input.context.lockToken}::uuid
                AND job.locked_until > clock_timestamp()
            )
          RETURNING 1
        )
        SELECT count(*)::int AS updated FROM changed
      `
    : await input.prisma.$queryRaw<Array<{ updated: number }>>`
        WITH changed AS (
          UPDATE public.google_reviews_schedules
          SET state = 'RETRY_WAIT',
              active_job_lock_token = NULL,
              next_attempt_at = ${input.runAt},
              next_run_at = ${input.runAt},
              last_error_code = ${input.code},
              updated_at = clock_timestamp()
          WHERE establishment_key = ${input.payload.establishmentKey}
            AND current_cycle_id = ${input.payload.cycleId}::uuid
            AND active_job_lock_token = ${input.context.lockToken}::uuid
            AND EXISTS (
              SELECT 1 FROM public.jobs AS job
              WHERE job.id = ${input.context.jobId}::uuid
                AND job.status = 'PROCESSING'::public.job_status
                AND job.lock_token = ${input.context.lockToken}::uuid
                AND job.locked_until > clock_timestamp()
            )
          RETURNING 1
        )
        SELECT count(*)::int AS updated FROM changed
      `;
  return rows[0]?.updated === 1;
}

async function publishSnapshot(input: {
  prisma: PrismaClient;
  payload: GoogleReviewsSyncPayload;
  context: JobHandlerContext;
  intervalHours: number;
  snapshot: unknown;
  fetchedAt: Date;
}) {
  return input.prisma.$transaction(async (transaction) => {
    const changed = await transaction.$queryRaw<Array<{ establishmentKey: string }>>`
      UPDATE public.google_reviews_schedules
      SET state = 'IDLE',
          current_cycle_id = NULL,
          active_job_lock_token = NULL,
          next_attempt_at = NULL,
          attempts_in_cycle = 0,
          consecutive_failures = 0,
          last_success_at = ${input.fetchedAt},
          last_error_code = NULL,
          next_run_at = ${input.fetchedAt}::timestamptz + (${input.intervalHours} * INTERVAL '1 hour'),
          updated_at = clock_timestamp()
      WHERE establishment_key = ${input.payload.establishmentKey}
        AND enabled = TRUE
        AND current_cycle_id = ${input.payload.cycleId}::uuid
        AND active_job_lock_token = ${input.context.lockToken}::uuid
        AND EXISTS (
          SELECT 1 FROM public.jobs AS job
          WHERE job.id = ${input.context.jobId}::uuid
            AND job.status = 'PROCESSING'::public.job_status
            AND job.lock_token = ${input.context.lockToken}::uuid
            AND job.locked_until > clock_timestamp()
        )
      RETURNING establishment_key AS "establishmentKey"
    `;
    if (!changed.length) return false;
    await transaction.googleReviewsSnapshot.upsert({
      where: { establishmentKey: input.payload.establishmentKey },
      create: {
        establishmentKey: input.payload.establishmentKey,
        snapshot: input.snapshot as Prisma.InputJsonValue,
        fetchedAt: input.fetchedAt,
        expiresAt: new Date(input.fetchedAt.getTime() + SNAPSHOT_TTL_MS),
        formatVersion: 1
      },
      update: {
        snapshot: input.snapshot as Prisma.InputJsonValue,
        fetchedAt: input.fetchedAt,
        expiresAt: new Date(input.fetchedAt.getTime() + SNAPSHOT_TTL_MS),
        formatVersion: 1
      }
    });
    return true;
  });
}

export function createGoogleReviewsSyncHandler(input: {
  prisma: PrismaClient;
  config: GoogleReviewsEnvironment;
  fetcher?: typeof fetch;
  now?: () => Date;
  random?: () => number;
}) {
  if (!input.config.enabled) return null;
  const client = createGoogleReviewsClient({ config: input.config, fetcher: input.fetcher, now: input.now });
  const now = input.now ?? (() => new Date());
  const random = input.random ?? Math.random;

  return async (payload: GoogleReviewsSyncPayload, context: JobHandlerContext): Promise<void | JobHandlerResult> => {
    workerLog("info", "google_reviews_sync_started", {
      establishmentKey: payload.establishmentKey,
      jobId: context.jobId,
      attempt: context.attempt
    });

    const reservation = await reserveAttempt({ prisma: input.prisma, payload, context });
    if (reservation.kind === "skip") {
      workerLog("warn", "google_reviews_sync_fenced", {
        establishmentKey: payload.establishmentKey,
        jobId: context.jobId,
        attempt: context.attempt
      });
      return;
    }
    if (reservation.kind === "defer") {
      workerLog("info", "google_reviews_sync_deferred", {
        establishmentKey: payload.establishmentKey,
        jobId: context.jobId,
        retryAt: reservation.runAt.toISOString(),
        code: "GOOGLE_RETRY"
      });
      return { kind: "deferred", runAt: reservation.runAt, code: "GOOGLE_RETRY" };
    }
    if (reservation.kind === "exhausted") {
      const changed = await input.prisma.$executeRaw`
        UPDATE public.google_reviews_schedules
        SET state = 'COOLDOWN',
            current_cycle_id = NULL,
            active_job_lock_token = NULL,
            next_attempt_at = NULL,
            attempts_in_cycle = 0,
            consecutive_failures = consecutive_failures + 1,
            last_error_code = 'GOOGLE_RETRY_LIMIT',
            next_run_at = clock_timestamp() + (${FAILURE_COOLDOWN_MS} * INTERVAL '1 millisecond'),
            updated_at = clock_timestamp()
        WHERE establishment_key = ${payload.establishmentKey}
          AND current_cycle_id = ${payload.cycleId}::uuid
          AND EXISTS (
            SELECT 1 FROM public.jobs AS job
            WHERE job.id = ${context.jobId}::uuid
              AND job.status = 'PROCESSING'::public.job_status
              AND job.lock_token = ${context.lockToken}::uuid
              AND job.locked_until > clock_timestamp()
          )
      `;
      if (changed !== 1) return;
      workerLog("error", "google_reviews_sync_failed", {
        establishmentKey: payload.establishmentKey,
        jobId: context.jobId,
        attempt: context.attempt,
        code: "GOOGLE_RETRY_LIMIT"
      });
      return;
    }

    try {
      const result = await client.fetchSnapshot(context.signal);
      const fetchedAt = now();
      const published = await publishSnapshot({
        prisma: input.prisma,
        payload,
        context,
        intervalHours: reservation.schedule.intervalHours,
        snapshot: result.data,
        fetchedAt
      });
      if (!published) {
        workerLog("warn", "google_reviews_sync_fenced", {
          establishmentKey: payload.establishmentKey,
          jobId: context.jobId,
          attempt: context.attempt
        });
        return;
      }
      workerLog("info", "google_reviews_snapshot_updated", {
        establishmentKey: payload.establishmentKey,
        reviewCount: result.data.reviews.length,
        fetchedAt: fetchedAt.toISOString(),
        expiresAt: new Date(fetchedAt.getTime() + SNAPSHOT_TTL_MS).toISOString()
      });
      workerLog("info", "google_reviews_sync_completed", {
        establishmentKey: payload.establishmentKey,
        jobId: context.jobId,
        attempt: context.attempt,
        nextRunAt: new Date(fetchedAt.getTime() + reservation.schedule.intervalHours * 60 * 60 * 1_000).toISOString()
      });
      return;
    } catch (error) {
      if (context.signal.aborted) throw error;
      if (!(error instanceof GoogleReviewsApiError)) {
        const name = error instanceof Error ? error.name : "UnknownError";
        const errorType = /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(name) ? name : "UnknownError";
        const rawCode = error && typeof error === "object" && "code" in error
          ? (error as { code?: unknown }).code
          : undefined;
        const errorCode = typeof rawCode === "string" && /^[A-Z0-9_]{1,64}$/.test(rawCode)
          ? rawCode
          : "GOOGLE_INTERNAL_ERROR";
        workerLog("error", "google_reviews_sync_internal_error", {
          establishmentKey: payload.establishmentKey,
          jobId: context.jobId,
          attempt: context.attempt,
          errorType,
          errorCode,
          code: "GOOGLE_INTERNAL_ERROR"
        });
      }
      const failure = error instanceof GoogleReviewsApiError
        ? error
        : new GoogleReviewsApiError("GOOGLE_INTERNAL_ERROR", "transient");
      const final = failure.kind === "permanent" || reservation.schedule.attemptsInCycle >= MAX_ATTEMPTS_PER_CYCLE;
      const fallbackAt = new Date(now().getTime() + retryDelayMs(reservation.schedule.attemptsInCycle, random));
      const runAt = failure.retryAt ? maxDate(maxDate(failure.retryAt, fallbackAt), reservation.schedule.nextAttemptAt ?? fallbackAt) : maxDate(fallbackAt, reservation.schedule.nextAttemptAt ?? fallbackAt);
      const updated = await updateCycleFailure({
        prisma: input.prisma,
        payload,
        context,
        code: failure.code,
        runAt,
        final
      });
      if (!updated) {
        workerLog("warn", "google_reviews_sync_fenced", {
          establishmentKey: payload.establishmentKey,
          jobId: context.jobId,
          attempt: context.attempt
        });
        return;
      }

      if (failure.code === "GOOGLE_INVALID_GRANT") {
        workerLog("error", "google_reviews_credentials_invalid", {
          establishmentKey: payload.establishmentKey,
          jobId: context.jobId,
          attempt: context.attempt,
          code: failure.code
        });
      } else if (failure.kind === "rate_limit") {
        workerLog("warn", "google_reviews_rate_limited", {
          establishmentKey: payload.establishmentKey,
          jobId: context.jobId,
          attempt: context.attempt,
          retryAt: runAt.toISOString(),
          code: failure.code
        });
        if (!final) return { kind: "deferred", runAt, code: "GOOGLE_RETRY" };
      } else if (failure.kind === "transient" && !final) {
        workerLog("warn", "google_reviews_sync_retry_scheduled", {
          establishmentKey: payload.establishmentKey,
          jobId: context.jobId,
          attempt: context.attempt,
          retryAt: runAt.toISOString(),
          code: failure.code
        });
        return { kind: "deferred", runAt, code: "GOOGLE_RETRY" };
      } else {
        workerLog("error", "google_reviews_sync_failed", {
          establishmentKey: payload.establishmentKey,
          jobId: context.jobId,
          attempt: context.attempt,
          retryAt: runAt.toISOString(),
          code: failure.code
        });
      }
      return;
    }
  };
}
