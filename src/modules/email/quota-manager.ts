import { Prisma, type PrismaClient } from "../../generated/prisma/client";
import type { ClaimedJob } from "../../worker/queue-store";
import type { EmailProviderName, ProviderQuotaObservation } from "./providers";

type Database = Pick<PrismaClient, "$queryRaw" | "$executeRaw" | "$transaction">;

export type ProviderLimits = {
  dailyLimit: number;
  monthlyLimit?: number;
  marginPercent: number;
};

export type ReservedAttempt = {
  kind: "reserved";
  attemptId: string;
  reservationId: string;
  attemptNumber: number;
  idempotencyKey: string;
};

export type ReservationResult = ReservedAttempt
  | { kind: "quota"; nextAvailableAt: Date }
  | { kind: "circuit"; nextAvailableAt: Date }
  | { kind: "accepted" }
  | { kind: "terminal" }
  | { kind: "indeterminate" }
  | { kind: "lease_lost" };

type ReservationRow = { createdAt: Date; recipientUnits: number; status: string };
type TimeRow = { now: Date };
const RESEND_MONTHLY_ACCOUNTING_WINDOW_MS = 32 * 24 * 60 * 60 * 1_000;

export function reconciliationDelayMs(provider: EmailProviderName, replayCount = 0) {
  return provider === "RESEND" && replayCount < 2 ? 5 * 60_000 : 24 * 60 * 60_000;
}

export function effectiveLimit(limit: number, marginPercent: number) {
  return Math.floor(limit * (100 - marginPercent) / 100);
}

export function capacityAvailableAt(
  rows: readonly ReservationRow[],
  recipientUnits: number,
  limit: number,
  windowMs: number,
  now: Date
) {
  const active = rows.filter((row) => row.createdAt.getTime() > now.getTime() - windowMs);
  const total = active.reduce((sum, row) => sum + row.recipientUnits, 0);
  const unitsToRelease = total + recipientUnits - limit;
  if (unitsToRelease <= 0) return now;
  let released = 0;
  for (const row of [...active].sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())) {
    released += row.recipientUnits;
    if (released >= unitsToRelease) return new Date(row.createdAt.getTime() + windowMs);
  }
  return null;
}

export function jitteredRunAt(date: Date, random: () => number = Math.random) {
  return new Date(date.getTime() + Math.floor(random() * 60_000));
}

function nextQuotaTime(input: {
  provider: EmailProviderName;
  daily: ReservationRow[];
  monthly: ReservationRow[];
  units: number;
  limits: ProviderLimits;
  now: Date;
  effectiveDailyUsed: number;
  effectiveMonthlyUsed: number;
  monthlyQuotaObservedAt?: Date | null;
}) {
  const dailyLimit = effectiveLimit(input.limits.dailyLimit, input.limits.marginPercent);
  let dailyAt: Date | null;
  if (input.effectiveDailyUsed + input.units <= dailyLimit) dailyAt = input.now;
  else if (input.provider === "RESEND") {
    dailyAt = new Date(Date.UTC(input.now.getUTCFullYear(), input.now.getUTCMonth(), input.now.getUTCDate() + 1));
  } else {
    dailyAt = capacityAvailableAt(input.daily, input.units, dailyLimit, 24 * 60 * 60 * 1000, input.now);
  }
  let monthlyAt: Date | null = input.limits.monthlyLimit === undefined
    ? input.now
    : input.effectiveMonthlyUsed + input.units <= effectiveLimit(input.limits.monthlyLimit, input.limits.marginPercent)
      ? input.now
      : capacityAvailableAt(input.monthly, input.units, effectiveLimit(input.limits.monthlyLimit, input.limits.marginPercent), RESEND_MONTHLY_ACCOUNTING_WINDOW_MS, input.now);
  if (
    input.provider === "RESEND"
    && input.limits.monthlyLimit !== undefined
    && input.effectiveMonthlyUsed + input.units > effectiveLimit(input.limits.monthlyLimit, input.limits.marginPercent)
  ) {
    const observedRelease = input.monthlyQuotaObservedAt
      ? new Date(input.monthlyQuotaObservedAt.getTime() + RESEND_MONTHLY_ACCOUNTING_WINDOW_MS)
      : new Date(input.now.getTime() + RESEND_MONTHLY_ACCOUNTING_WINDOW_MS);
    monthlyAt = monthlyAt ? new Date(Math.max(monthlyAt.getTime(), observedRelease.getTime())) : observedRelease;
  }
  if (!dailyAt || !monthlyAt) return null;
  return new Date(Math.max(dailyAt.getTime(), monthlyAt.getTime()));
}

async function getReservations(transaction: Prisma.TransactionClient, provider: EmailProviderName, window: "daily" | "monthly") {
  if (window === "daily" && provider === "RESEND") {
    return transaction.$queryRaw<ReservationRow[]>(Prisma.sql`
      SELECT created_at AS "createdAt", recipient_units AS "recipientUnits", status::text AS status
      FROM public.email_quota_reservations
      WHERE provider = ${provider}::public.email_provider
        AND status <> 'RELEASED'::public.email_quota_reservation_status
        AND created_at >= (date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')
      ORDER BY created_at
    `);
  }
  if (window === "daily") {
    return transaction.$queryRaw<ReservationRow[]>(Prisma.sql`
      SELECT created_at AS "createdAt", recipient_units AS "recipientUnits", status::text AS status
      FROM public.email_quota_reservations
      WHERE provider = ${provider}::public.email_provider
        AND status <> 'RELEASED'::public.email_quota_reservation_status
        AND created_at > clock_timestamp() - INTERVAL '24 hours'
      ORDER BY created_at
    `);
  }
  return transaction.$queryRaw<ReservationRow[]>(Prisma.sql`
    SELECT created_at AS "createdAt", recipient_units AS "recipientUnits", status::text AS status
    FROM public.email_quota_reservations
    WHERE provider = ${provider}::public.email_provider
      AND status <> 'RELEASED'::public.email_quota_reservation_status
      AND created_at > clock_timestamp() - INTERVAL '32 days'
    ORDER BY created_at
  `);
}

export async function reserveProviderAttempt(
  prisma: Database,
  input: {
    provider: EmailProviderName;
    deliveryId: string;
    job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">;
    recipientUnits: number;
    payloadFingerprint: string;
    limits: ProviderLimits;
    probeLeaseMs: number;
  }
): Promise<ReservationResult> {
  return prisma.$transaction(async (transaction) => {
    const owned = await transaction.$queryRaw<Array<{ id: string; status: string }>>(Prisma.sql`
      SELECT delivery.id::text AS id, delivery.status::text AS status
      FROM public.email_deliveries AS delivery
      JOIN public.jobs AS job ON job.id = delivery.job_id
      WHERE delivery.id = ${input.deliveryId}::uuid
        AND job.id = ${input.job.id}::uuid
        AND job.status = 'PROCESSING'::public.job_status
        AND job.locked_by = ${input.job.lockedBy}
        AND job.lock_token = ${input.job.lockToken}::uuid
        AND job.locked_until > clock_timestamp()
      FOR UPDATE OF delivery, job
    `);
    if (!owned[0]) return { kind: "lease_lost" };
    if (owned[0].status === "ACCEPTED") return { kind: "accepted" };
    if (owned[0].status === "FAILED") return { kind: "terminal" };
    if (owned[0].status === "INDETERMINATE") return { kind: "indeterminate" };

    const abandoned = await transaction.$queryRaw<Array<{ attemptId: string }>>(Prisma.sql`
      UPDATE public.email_delivery_attempts AS attempt
      SET status = 'REJECTED'::public.email_attempt_status,
          result_class = 'abandoned_before_send',
          error_code = 'ABANDONED_BEFORE_SEND',
          completed_at = clock_timestamp()
      FROM public.email_quota_reservations AS reservation
      WHERE attempt.quota_reservation_id = reservation.id
        AND attempt.delivery_id = ${input.deliveryId}::uuid
        AND attempt.status = 'RESERVED'::public.email_attempt_status
        AND reservation.status = 'RESERVED'::public.email_quota_reservation_status
      RETURNING attempt.id::text AS "attemptId"
    `);
    if (abandoned.length > 0) {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_quota_reservations AS reservation
        SET status = 'RELEASED'::public.email_quota_reservation_status,
            updated_at = clock_timestamp()
        FROM public.email_delivery_attempts AS attempt
        WHERE attempt.id IN (${Prisma.join(abandoned.map((row) => Prisma.sql`${row.attemptId}::uuid`))})
          AND reservation.id = attempt.quota_reservation_id
      `);
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_deliveries SET status = 'PENDING'::public.email_delivery_status,
          provider = NULL, updated_at = clock_timestamp()
        WHERE id = ${input.deliveryId}::uuid AND status = 'PROCESSING'::public.email_delivery_status
      `);
    }

    const unresolved = await transaction.$queryRaw<Array<{
      id: string;
      provider: EmailProviderName;
      replayCount: number;
    }>>(Prisma.sql`
      SELECT id::text AS id, provider::text AS provider, replay_count AS "replayCount"
      FROM public.email_delivery_attempts
      WHERE delivery_id = ${input.deliveryId}::uuid
        AND status IN ('STARTED'::public.email_attempt_status, 'INDETERMINATE'::public.email_attempt_status)
      ORDER BY attempt_number DESC LIMIT 1
    `);
    if (unresolved[0]) {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_delivery_attempts
        SET status = 'INDETERMINATE'::public.email_attempt_status,
            result_class = COALESCE(result_class, 'recovered_started_attempt'),
            error_code = COALESCE(error_code, 'RESULT_INDETERMINATE'),
            started_at = COALESCE(started_at, created_at),
            completed_at = COALESCE(completed_at, clock_timestamp())
        WHERE id = ${unresolved[0].id}::uuid
      `);
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_quota_reservations AS reservation
        SET status = 'INDETERMINATE'::public.email_quota_reservation_status,
            updated_at = clock_timestamp()
        FROM public.email_delivery_attempts AS attempt
        WHERE attempt.quota_reservation_id = reservation.id
          AND attempt.id = ${unresolved[0].id}::uuid
      `);
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_deliveries
        SET status = 'INDETERMINATE'::public.email_delivery_status,
            reconciliation_at = clock_timestamp() + (${reconciliationDelayMs(unresolved[0].provider, unresolved[0].replayCount)} * INTERVAL '1 millisecond'),
            last_error_code = 'RESULT_INDETERMINATE',
            updated_at = clock_timestamp()
        WHERE id = ${input.deliveryId}::uuid
      `);
      return { kind: "indeterminate" };
    }

    await transaction.$queryRaw<Array<{ lockAcquired: boolean }>>(Prisma.sql`
      SELECT pg_advisory_xact_lock(hashtext(${`email-quota:${input.provider}`})) IS NULL AS "lockAcquired"
    `);
    const timeRows = await transaction.$queryRaw<TimeRow[]>(Prisma.sql`SELECT clock_timestamp() AS now`);
    const now = timeRows[0]?.now ?? new Date();
    const daily = await getReservations(transaction, input.provider, "daily");
    const monthly = input.limits.monthlyLimit === undefined
      ? []
      : await getReservations(transaction, input.provider, "monthly");
    const stateRows = await transaction.$queryRaw<Array<{
      circuitState: string;
      openUntil: Date | null;
      probeLeaseUntil: Date | null;
      observedDailyQuota: number | null;
      dailyQuotaObservedAt: Date | null;
      observedMonthlyQuota: number | null;
      monthlyQuotaObservedAt: Date | null;
      lastErrorCode: string | null;
    }>>(Prisma.sql`
      SELECT circuit_state::text AS "circuitState", open_until AS "openUntil",
        probe_lease_until AS "probeLeaseUntil", observed_daily_quota AS "observedDailyQuota",
        daily_quota_observed_at AS "dailyQuotaObservedAt",
        observed_monthly_quota AS "observedMonthlyQuota",
        monthly_quota_observed_at AS "monthlyQuotaObservedAt",
        last_error_code AS "lastErrorCode"
      FROM public.email_provider_state WHERE provider = ${input.provider}::public.email_provider
      FOR UPDATE
    `);
    const state = stateRows[0];
    const utcDayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    const dailyWindowStart = input.provider === "RESEND" ? utcDayStart : now.getTime() - 24 * 60 * 60 * 1000;
    const monthlyWindowStart = now.getTime() - RESEND_MONTHLY_ACCOUNTING_WINDOW_MS;
    const dailyRelevant = daily.filter((row) => row.createdAt.getTime() >= dailyWindowStart);
    const monthlyRelevant = monthly.filter((row) => row.createdAt.getTime() >= monthlyWindowStart);
    const dailyObservationIsCurrent = input.provider === "RESEND"
      && state?.dailyQuotaObservedAt !== null
      && state?.dailyQuotaObservedAt !== undefined
      && state.dailyQuotaObservedAt.getTime() >= utcDayStart;
    const monthlyObservationIsCurrent = input.provider === "RESEND"
      && state?.monthlyQuotaObservedAt !== null
      && state?.monthlyQuotaObservedAt !== undefined
      && state.monthlyQuotaObservedAt.getTime() >= monthlyWindowStart;
    const dailyObservedIncrement = dailyObservationIsCurrent && state?.dailyQuotaObservedAt
      ? dailyRelevant.filter((row) => row.createdAt.getTime() > state.dailyQuotaObservedAt!.getTime())
        .reduce((sum, row) => sum + row.recipientUnits, 0)
      : 0;
    const dailyLocal = dailyRelevant.reduce((sum, row) => sum + row.recipientUnits, 0);
    const dailyUsed = dailyObservationIsCurrent
      && state?.observedDailyQuota !== null
      && state?.observedDailyQuota !== undefined
      ? state.observedDailyQuota + dailyObservedIncrement
      : dailyLocal;
    const monthlyLocal = monthlyRelevant.reduce((sum, row) => sum + row.recipientUnits, 0);
    const monthlyObservedIncrement = monthlyObservationIsCurrent && state?.monthlyQuotaObservedAt
      ? monthlyRelevant.filter((row) => row.createdAt.getTime() > state.monthlyQuotaObservedAt!.getTime())
        .reduce((sum, row) => sum + row.recipientUnits, 0)
      : 0;
    const monthlyUsed = monthlyObservationIsCurrent
      && state?.observedMonthlyQuota !== null
      && state?.observedMonthlyQuota !== undefined
      ? state.observedMonthlyQuota + monthlyObservedIncrement
      : monthlyLocal;
    const availableAt = nextQuotaTime({
      provider: input.provider,
      daily: dailyRelevant,
      monthly: monthlyRelevant,
      units: input.recipientUnits,
      limits: input.limits,
      now,
      effectiveDailyUsed: dailyUsed,
      effectiveMonthlyUsed: monthlyUsed,
      monthlyQuotaObservedAt: monthlyObservationIsCurrent ? state?.monthlyQuotaObservedAt : null
    });
    const dailyCapacity = effectiveLimit(input.limits.dailyLimit, input.limits.marginPercent);
    const monthlyCapacity = input.limits.monthlyLimit === undefined
      ? Number.POSITIVE_INFINITY
      : effectiveLimit(input.limits.monthlyLimit, input.limits.marginPercent);
    if (dailyUsed + input.recipientUnits > dailyCapacity || monthlyUsed + input.recipientUnits > monthlyCapacity) {
      return { kind: "quota", nextAvailableAt: availableAt ?? new Date(now.getTime() + RESEND_MONTHLY_ACCOUNTING_WINDOW_MS) };
    }
    if (!state) return { kind: "circuit", nextAvailableAt: new Date(now.getTime() + 60_000) };
    if (state.circuitState === "OPEN" && state.openUntil && state.openUntil > now) {
      if (state.lastErrorCode === "PROVIDER_DAILY_QUOTA_EXHAUSTED"
        || state.lastErrorCode === "PROVIDER_MONTHLY_QUOTA_EXHAUSTED"
        || state.lastErrorCode === "PROVIDER_QUOTA_EXHAUSTED") {
        return { kind: "quota", nextAvailableAt: state.openUntil };
      }
      return { kind: "circuit", nextAvailableAt: state.openUntil };
    }
    if (state.circuitState === "HALF_OPEN" && state.probeLeaseUntil && state.probeLeaseUntil > now) {
      return { kind: "circuit", nextAvailableAt: state.probeLeaseUntil };
    }
    if (state.circuitState !== "CLOSED") {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_provider_state
        SET circuit_state = 'HALF_OPEN'::public.email_circuit_state,
            probe_lease_until = clock_timestamp() + (${input.probeLeaseMs} * INTERVAL '1 millisecond'),
            updated_at = clock_timestamp()
        WHERE provider = ${input.provider}::public.email_provider
      `);
    }

    const countRows = await transaction.$queryRaw<Array<{ nextNumber: number }>>(Prisma.sql`
      SELECT COALESCE(MAX(attempt_number), 0)::int + 1 AS "nextNumber"
      FROM public.email_delivery_attempts WHERE delivery_id = ${input.deliveryId}::uuid
    `);
    const attemptNumber = countRows[0]?.nextNumber ?? 1;
    const idempotencyKey = `delivery:${input.deliveryId}:attempt:${attemptNumber}`;
    const reservationRows = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      INSERT INTO public.email_quota_reservations (provider, recipient_units, status)
      VALUES (
        ${input.provider}::public.email_provider,
        ${input.recipientUnits},
        'RESERVED'::public.email_quota_reservation_status
      ) RETURNING id::text AS id
    `);
    const reservationId = reservationRows[0]?.id;
    if (!reservationId) throw new Error("EMAIL_QUOTA_RESERVATION_FAILED");
    const attemptRows = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      INSERT INTO public.email_delivery_attempts
        (delivery_id, provider, attempt_number, idempotency_key, payload_fingerprint, status, quota_reservation_id)
      VALUES (
        ${input.deliveryId}::uuid,
        ${input.provider}::public.email_provider,
        ${attemptNumber},
        ${idempotencyKey},
        ${input.payloadFingerprint},
        'RESERVED'::public.email_attempt_status,
        ${reservationId}::uuid
      ) RETURNING id::text AS id
    `);
    const attemptId = attemptRows[0]?.id;
    if (!attemptId) throw new Error("EMAIL_ATTEMPT_CREATE_FAILED");
    await transaction.$executeRaw(Prisma.sql`
      UPDATE public.email_deliveries
      SET status = 'PROCESSING'::public.email_delivery_status,
          provider = ${input.provider}::public.email_provider,
          updated_at = clock_timestamp()
      WHERE id = ${input.deliveryId}::uuid
    `);
    return { kind: "reserved", attemptId, reservationId, attemptNumber, idempotencyKey };
  });
}

export async function startReservedAttempt(
  prisma: Database,
  input: { attemptId: string; job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken"> }
) {
  return prisma.$transaction(async (transaction) => {
    const validLease = await transaction.$queryRaw<Array<{ valid: boolean }>>(Prisma.sql`
      SELECT EXISTS (
        SELECT 1 FROM public.jobs
        WHERE id = ${input.job.id}::uuid
          AND status = 'PROCESSING'::public.job_status
          AND locked_by = ${input.job.lockedBy}
          AND lock_token = ${input.job.lockToken}::uuid
          AND locked_until > clock_timestamp()
      ) AS valid
    `);
    if (!validLease[0]?.valid) return false;
    const updated = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE public.email_delivery_attempts
      SET status = 'STARTED'::public.email_attempt_status,
          started_at = clock_timestamp()
      WHERE id = ${input.attemptId}::uuid
        AND status = 'RESERVED'::public.email_attempt_status
      RETURNING id::text AS id
    `);
    if (!updated[0]) return false;
    await transaction.$executeRaw(Prisma.sql`
      UPDATE public.email_quota_reservations AS reservation
      SET status = 'STARTED'::public.email_quota_reservation_status,
          updated_at = clock_timestamp()
      FROM public.email_delivery_attempts AS attempt
      WHERE attempt.id = ${input.attemptId}::uuid
        AND reservation.id = attempt.quota_reservation_id
    `);
    return true;
  });
}

export async function beginResendIdempotentReplay(
  prisma: Database,
  input: {
    deliveryId: string;
    payloadFingerprint: string;
    job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">;
  }
) {
  return prisma.$transaction(async (transaction) => {
    const rows = await transaction.$queryRaw<Array<{
      attemptId: string;
      idempotencyKey: string;
      payloadFingerprint: string;
      replayCount: number;
    }>>(Prisma.sql`
      SELECT attempt.id::text AS "attemptId",
        attempt.idempotency_key AS "idempotencyKey",
        attempt.payload_fingerprint AS "payloadFingerprint",
        attempt.replay_count AS "replayCount"
      FROM public.email_deliveries AS delivery
      JOIN public.email_delivery_attempts AS attempt ON attempt.delivery_id = delivery.id
      JOIN public.email_quota_reservations AS reservation ON reservation.id = attempt.quota_reservation_id
      JOIN public.jobs AS job ON job.id = delivery.job_id
      WHERE delivery.id = ${input.deliveryId}::uuid
        AND delivery.status IN ('INDETERMINATE'::public.email_delivery_status, 'PROCESSING'::public.email_delivery_status)
        AND attempt.provider = 'RESEND'::public.email_provider
        AND attempt.status = 'INDETERMINATE'::public.email_attempt_status
        AND attempt.started_at >= clock_timestamp() - INTERVAL '23 hours'
        AND attempt.replay_count < 2
        AND reservation.status = 'INDETERMINATE'::public.email_quota_reservation_status
        AND job.id = ${input.job.id}::uuid
        AND job.status = 'PROCESSING'::public.job_status
        AND job.locked_by = ${input.job.lockedBy}
        AND job.lock_token = ${input.job.lockToken}::uuid
        AND job.locked_until > clock_timestamp()
      ORDER BY attempt.attempt_number DESC
      LIMIT 1
      FOR UPDATE OF delivery, attempt, reservation, job
    `);
    const attempt = rows[0];
    if (!attempt) return null;
    if (attempt.payloadFingerprint !== input.payloadFingerprint) {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_delivery_attempts
        SET result_class = 'idempotency_content_changed',
            error_code = 'IDEMPOTENCY_CONTENT_CHANGED'
        WHERE id = ${attempt.attemptId}::uuid
          AND status = 'INDETERMINATE'::public.email_attempt_status
          AND payload_fingerprint <> ${input.payloadFingerprint}
      `);
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_deliveries
        SET last_error_code = 'IDEMPOTENCY_CONTENT_CHANGED',
            reconciliation_at = clock_timestamp() + INTERVAL '24 hours',
            updated_at = clock_timestamp()
        WHERE id = ${input.deliveryId}::uuid
          AND status = 'INDETERMINATE'::public.email_delivery_status
      `);
      return { kind: "content_mismatch" as const, attemptId: attempt.attemptId };
    }

    const updated = await transaction.$executeRaw(Prisma.sql`
      UPDATE public.email_delivery_attempts
      SET status = 'STARTED'::public.email_attempt_status,
          replay_count = replay_count + 1,
          result_class = 'resend_idempotent_replay',
          error_code = NULL,
          completed_at = NULL
      WHERE id = ${attempt.attemptId}::uuid
        AND status = 'INDETERMINATE'::public.email_attempt_status
        AND replay_count = ${attempt.replayCount}
    `);
    if (updated !== 1) return null;
    await transaction.$executeRaw(Prisma.sql`
      UPDATE public.email_deliveries
      SET status = 'PROCESSING'::public.email_delivery_status,
          reconciliation_at = NULL,
          updated_at = clock_timestamp()
      WHERE id = ${input.deliveryId}::uuid
        AND status IN ('INDETERMINATE'::public.email_delivery_status, 'PROCESSING'::public.email_delivery_status)
    `);
    return {
      attemptId: attempt.attemptId,
      idempotencyKey: attempt.idempotencyKey,
      replayCount: attempt.replayCount + 1
    };
  });
}

export async function finishProviderAttempt(
  prisma: Database,
  input: {
    attemptId: string;
    job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">;
    result: "accepted" | "rejected" | "indeterminate";
    resultClass: string;
    externalMessageId?: string;
    errorCode?: string;
    quotaObservation?: ProviderQuotaObservation;
    durationMs: number;
    breakerFailure?: boolean;
    providerCooldownMs?: number;
    breakerThreshold: number;
    breakerCooldownMs: number;
  }
) {
  return prisma.$transaction(async (transaction) => {
    const rows = await transaction.$queryRaw<Array<{
      provider: EmailProviderName;
      deliveryId: string;
      replayCount: number;
    }>>(Prisma.sql`
      SELECT attempt.provider::text AS provider, attempt.delivery_id::text AS "deliveryId",
        attempt.replay_count AS "replayCount"
      FROM public.jobs AS job
      JOIN public.email_deliveries AS delivery ON delivery.job_id = job.id
      JOIN public.email_delivery_attempts AS attempt ON attempt.delivery_id = delivery.id
      WHERE attempt.id = ${input.attemptId}::uuid
        AND job.id = ${input.job.id}::uuid
        AND job.status = 'PROCESSING'::public.job_status
        AND job.locked_by = ${input.job.lockedBy}
        AND job.lock_token = ${input.job.lockToken}::uuid
        AND job.locked_until > clock_timestamp()
        AND delivery.status NOT IN ('ACCEPTED'::public.email_delivery_status, 'FAILED'::public.email_delivery_status)
      FOR UPDATE OF delivery, job
    `);
    const attempt = rows[0];
    if (!attempt) return false;
    const status = input.result === "accepted" ? "ACCEPTED" : input.result === "rejected" ? "REJECTED" : "INDETERMINATE";
    const updatedAttempt = await transaction.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE public.email_delivery_attempts
      SET status = ${status}::public.email_attempt_status,
          result_class = ${input.resultClass},
          external_message_id = ${input.externalMessageId ?? null},
          error_code = ${input.errorCode ?? null},
          completed_at = clock_timestamp(),
          duration_ms = ${Math.max(0, Math.floor(input.durationMs))}
      WHERE id = ${input.attemptId}::uuid
        AND status IN ('STARTED'::public.email_attempt_status, 'INDETERMINATE'::public.email_attempt_status)
      RETURNING id::text AS id
    `);
    if (!updatedAttempt[0]) return false;
    const reservationStatus = input.result === "accepted" ? "CONSUMED" : input.result === "rejected" ? "RELEASED" : "INDETERMINATE";
    await transaction.$executeRaw(Prisma.sql`
      UPDATE public.email_quota_reservations AS reservation
      SET status = ${reservationStatus}::public.email_quota_reservation_status,
          updated_at = clock_timestamp()
      FROM public.email_delivery_attempts AS attempt
      WHERE attempt.id = ${input.attemptId}::uuid
        AND reservation.id = attempt.quota_reservation_id
    `);
    if (input.result === "accepted") {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_deliveries
        SET status = 'ACCEPTED'::public.email_delivery_status,
            provider = ${attempt.provider}::public.email_provider,
            external_message_id = ${input.externalMessageId ?? null},
            accepted_at = clock_timestamp(),
            reconciliation_at = NULL,
            last_error_code = NULL,
            failed_at = NULL,
            updated_at = clock_timestamp()
        WHERE id = ${attempt.deliveryId}::uuid
          AND status <> 'ACCEPTED'::public.email_delivery_status
      `);
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_provider_state
        SET circuit_state = 'CLOSED'::public.email_circuit_state,
            consecutive_errors = 0, open_until = NULL, probe_lease_until = NULL,
            last_error_code = NULL,
            updated_at = clock_timestamp()
        WHERE provider = ${attempt.provider}::public.email_provider
      `);
    } else if (input.result === "rejected") {
      const permanentlyFailed = input.errorCode === "PROVIDER_REJECTED";
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_deliveries
        SET status = CASE WHEN ${permanentlyFailed}
              THEN 'FAILED'::public.email_delivery_status
              ELSE 'PENDING'::public.email_delivery_status
            END,
            last_error_code = ${input.errorCode ?? "PROVIDER_REJECTED"},
            failed_at = CASE WHEN ${permanentlyFailed} THEN clock_timestamp() ELSE NULL END,
            reconciliation_at = NULL,
            updated_at = clock_timestamp()
        WHERE id = ${attempt.deliveryId}::uuid
          AND status NOT IN ('ACCEPTED'::public.email_delivery_status, 'FAILED'::public.email_delivery_status)
      `);
      if (input.errorCode === "PROVIDER_CONFIGURATION") {
        await transaction.$executeRaw(Prisma.sql`
          UPDATE public.email_provider_state
          SET circuit_state = 'OPEN'::public.email_circuit_state,
              last_error_code = ${input.errorCode},
              open_until = clock_timestamp() + (${Math.max(30_000, input.providerCooldownMs ?? 30 * 60_000)} * INTERVAL '1 millisecond'),
              probe_lease_until = NULL,
              updated_at = clock_timestamp()
          WHERE provider = ${attempt.provider}::public.email_provider
        `);
      } else if ([
        "PROVIDER_RATE_LIMIT",
        "PROVIDER_DAILY_QUOTA_EXHAUSTED",
        "PROVIDER_MONTHLY_QUOTA_EXHAUSTED",
        "PROVIDER_QUOTA_EXHAUSTED"
      ].includes(input.errorCode ?? "")) {
        await transaction.$executeRaw(Prisma.sql`
          UPDATE public.email_provider_state
          SET circuit_state = 'OPEN'::public.email_circuit_state,
              consecutive_errors = 0,
              last_error_code = ${input.errorCode},
              open_until = clock_timestamp() + (${Math.max(30_000, input.providerCooldownMs ?? 60_000)} * INTERVAL '1 millisecond'),
              probe_lease_until = NULL,
              updated_at = clock_timestamp()
          WHERE provider = ${attempt.provider}::public.email_provider
        `);
      } else if (input.errorCode === "PROVIDER_REJECTED") {
        await transaction.$executeRaw(Prisma.sql`
          UPDATE public.email_provider_state
          SET circuit_state = 'CLOSED'::public.email_circuit_state,
              consecutive_errors = 0, open_until = NULL, probe_lease_until = NULL,
              last_error_code = NULL,
              updated_at = clock_timestamp()
          WHERE provider = ${attempt.provider}::public.email_provider
            AND circuit_state = 'HALF_OPEN'::public.email_circuit_state
        `);
      }
    } else {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_deliveries
        SET status = 'INDETERMINATE'::public.email_delivery_status,
            reconciliation_at = clock_timestamp() + (${reconciliationDelayMs(attempt.provider, attempt.replayCount)} * INTERVAL '1 millisecond'),
            last_error_code = ${input.errorCode ?? "RESULT_INDETERMINATE"},
            updated_at = clock_timestamp()
        WHERE id = ${attempt.deliveryId}::uuid
          AND status <> 'ACCEPTED'::public.email_delivery_status
      `);
    }
    if (input.breakerFailure) {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_provider_state
        SET consecutive_errors = consecutive_errors + 1,
            circuit_state = CASE
              WHEN circuit_state = 'HALF_OPEN'::public.email_circuit_state
                OR consecutive_errors + 1 >= ${input.breakerThreshold}
                THEN 'OPEN'::public.email_circuit_state
              ELSE 'CLOSED'::public.email_circuit_state
            END,
            open_until = CASE
              WHEN circuit_state = 'HALF_OPEN'::public.email_circuit_state
                OR consecutive_errors + 1 >= ${input.breakerThreshold}
                THEN clock_timestamp() + (${input.breakerCooldownMs} * INTERVAL '1 millisecond')
              ELSE NULL
            END,
            last_error_code = ${input.errorCode ?? "RESULT_INDETERMINATE"},
            probe_lease_until = NULL,
            updated_at = clock_timestamp()
        WHERE provider = ${attempt.provider}::public.email_provider
      `);
    }
    if (input.quotaObservation?.dailyUsed !== undefined) {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_provider_state
        SET observed_daily_quota = CASE
              WHEN daily_quota_observed_at >= date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                THEN GREATEST(observed_daily_quota, ${input.quotaObservation.dailyUsed})
              ELSE ${input.quotaObservation.dailyUsed}
            END,
            daily_quota_observed_at = clock_timestamp(),
            updated_at = clock_timestamp()
        WHERE provider = ${attempt.provider}::public.email_provider
      `);
    }
    if (input.quotaObservation?.monthlyUsed !== undefined) {
      await transaction.$executeRaw(Prisma.sql`
        UPDATE public.email_provider_state
        SET observed_monthly_quota = CASE
              WHEN monthly_quota_observed_at > clock_timestamp() - INTERVAL '32 days'
                THEN GREATEST(observed_monthly_quota, ${input.quotaObservation.monthlyUsed})
              ELSE ${input.quotaObservation.monthlyUsed}
            END,
            monthly_quota_observed_at = clock_timestamp(),
            updated_at = clock_timestamp()
        WHERE provider = ${attempt.provider}::public.email_provider
      `);
    }
    return true;
  });
}

export async function deferDelivery(
  prisma: Database,
  deliveryId: string,
  job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">,
  code: string
) {
  return prisma.$executeRaw(Prisma.sql`
    UPDATE public.email_deliveries AS delivery
    SET status = 'WAITING_QUOTA'::public.email_delivery_status,
        provider = NULL,
        last_error_code = ${code},
        updated_at = clock_timestamp()
    FROM public.jobs AS job
    WHERE delivery.id = ${deliveryId}::uuid
      AND delivery.job_id = job.id
      AND job.id = ${job.id}::uuid
      AND job.status = 'PROCESSING'::public.job_status
      AND job.locked_by = ${job.lockedBy}
      AND job.lock_token = ${job.lockToken}::uuid
      AND job.locked_until > clock_timestamp()
      AND delivery.status NOT IN ('ACCEPTED'::public.email_delivery_status, 'FAILED'::public.email_delivery_status, 'INDETERMINATE'::public.email_delivery_status)
  `);
}

export async function scheduleIndeterminateReconciliation(
  prisma: Database,
  deliveryId: string,
  job: Pick<ClaimedJob, "id" | "lockedBy" | "lockToken">,
  runAt: Date
) {
  return prisma.$executeRaw(Prisma.sql`
    UPDATE public.email_deliveries AS delivery
    SET reconciliation_at = ${runAt}::timestamptz,
        updated_at = clock_timestamp()
    FROM public.jobs AS job
    WHERE delivery.id = ${deliveryId}::uuid
      AND delivery.job_id = job.id
      AND delivery.status = 'INDETERMINATE'::public.email_delivery_status
      AND job.id = ${job.id}::uuid
      AND job.status = 'PROCESSING'::public.job_status
      AND job.locked_by = ${job.lockedBy}
      AND job.lock_token = ${job.lockToken}::uuid
      AND job.locked_until > clock_timestamp()
  `);
}

export function nextProviderTime(
  results: Array<{ nextAvailableAt: Date }>,
  now = new Date(),
  random = Math.random
) {
  const next = results.map((result) => result.nextAvailableAt.getTime()).sort((a, b) => a - b)[0]
    ?? now.getTime() + 15 * 60_000;
  return jitteredRunAt(new Date(Math.max(now.getTime() + 1000, next)), random);
}
