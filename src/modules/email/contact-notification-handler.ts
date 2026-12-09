import { createHmac } from "node:crypto";
import { Prisma, type PrismaClient } from "../../generated/prisma/client";
import type { EmailEnvironment } from "../../config/email-env";
import { JobExecutionError, type ContactNotificationPayload, type JobHandlerContext, type JobHandlerResult } from "../jobs/job-contract";
import { workerLog } from "../../worker/logger";
import {
  CONTACT_NOTIFICATION_TEMPLATE_VERSION,
  renderContactNotificationEmail,
  type ContactNotificationData
} from "./contact-notification-template";
import {
  beginResendIdempotentReplay,
  deferDelivery,
  effectiveLimit,
  finishProviderAttempt,
  nextProviderTime,
  reconciliationDelayMs,
  reserveProviderAttempt,
  scheduleIndeterminateReconciliation,
  startReservedAttempt
} from "./quota-manager";
import type { EmailProviderAdapter, EmailProviderName } from "./providers";

type ContactRow = ContactNotificationData & { id: string };
type DeliveryRow = { id: string; status: string; externalMessageId: string | null };
type DeferredCode = Extract<JobHandlerResult, { kind: "deferred" }>["code"];
const reconciliationCheckDelayMs = 24 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;
const RESEND_MONTHLY_ACCOUNTING_WINDOW_MS = 32 * DAY_MS;

function resendReplayRunAt(replayCount: number) {
  return new Date(Date.now() + reconciliationDelayMs("RESEND", replayCount));
}

function indeterminateRunAt(provider: EmailProviderName) {
  return new Date(Date.now() + reconciliationDelayMs(provider));
}

function providerRetryAt(provider: EmailProviderName, code: string, retryAfterMs?: number, now = Date.now()) {
  if (retryAfterMs !== undefined) return new Date(now + Math.max(30_000, retryAfterMs));
  if (code === "PROVIDER_DAILY_QUOTA_EXHAUSTED") {
    if (provider === "RESEND") {
      return new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1));
    }
    return new Date(now + DAY_MS);
  }
  if (code === "PROVIDER_MONTHLY_QUOTA_EXHAUSTED") {
    return new Date(now + RESEND_MONTHLY_ACCOUNTING_WINDOW_MS);
  }
  if (code === "PROVIDER_QUOTA_EXHAUSTED") {
    return new Date(now + (provider === "BREVO" ? DAY_MS : RESEND_MONTHLY_ACCOUNTING_WINDOW_MS));
  }
  if (code === "PROVIDER_RATE_LIMIT") return new Date(now + 60_000);
  return new Date(now + 30 * 60_000);
}

async function findContact(prisma: PrismaClient, contactRequestId: string) {
  const rows = await prisma.$queryRaw<ContactRow[]>(Prisma.sql`
    SELECT id::text AS id, name, whatsapp, email, subject, service, source::text AS source,
      message, created_at AS "createdAt"
    FROM public.contact_requests WHERE id = ${contactRequestId}::uuid
    LIMIT 1
  `);
  return rows[0] ?? null;
}

async function getOrCreateDelivery(prisma: PrismaClient, input: {
  contactRequestId: string;
  jobId: string;
}) {
  await prisma.$executeRaw(Prisma.sql`
    INSERT INTO public.email_deliveries
      (notification_type, contact_request_id, job_id, idempotency_key, template_version)
    VALUES (
      'CONTACT_NOTIFICATION',
      ${input.contactRequestId}::uuid,
      ${input.jobId}::uuid,
      ${`contact-notification:${input.contactRequestId}`},
      ${CONTACT_NOTIFICATION_TEMPLATE_VERSION}
    )
    ON CONFLICT (notification_type, contact_request_id) DO NOTHING
  `);
  const rows = await prisma.$queryRaw<DeliveryRow[]>(Prisma.sql`
    SELECT id::text AS id, status::text AS status,
      external_message_id AS "externalMessageId"
    FROM public.email_deliveries
    WHERE notification_type = 'CONTACT_NOTIFICATION'
      AND contact_request_id = ${input.contactRequestId}::uuid
    LIMIT 1
  `);
  return rows[0] ?? null;
}

function providerLimits(provider: EmailProviderName, config: Extract<EmailEnvironment, { enabled: true }>) {
  return provider === "BREVO"
    ? { dailyLimit: config.brevoDailyLimit, marginPercent: config.quotaMarginPercent }
    : {
        dailyLimit: config.resendDailyLimit,
        monthlyLimit: config.resendMonthlyLimit,
        marginPercent: config.quotaMarginPercent
      };
}

function deferResult(runAt: Date, code: DeferredCode): JobHandlerResult {
  return { kind: "deferred", runAt, code };
}

function logProviderResult(input: {
  jobId: string;
  deliveryId: string;
  attemptId: string;
  provider: EmailProviderName;
  result: "accepted" | "rejected" | "indeterminate";
  code: string;
  durationMs: number;
}) {
  workerLog(input.result === "accepted" ? "info" : input.result === "indeterminate" ? "error" : "warn", `email_${input.result}`, {
    jobId: input.jobId,
    emailDeliveryId: input.deliveryId,
    emailAttemptId: input.attemptId,
    provider: input.provider,
    code: input.code,
    durationMs: input.durationMs
  });
}

function buildEmailMessage(contact: ContactRow, config: Extract<EmailEnvironment, { enabled: true }>) {
  return {
    fromAddress: config.fromAddress,
    fromName: config.fromName,
    to: config.notificationTo,
    ...renderContactNotificationEmail(contact)
  };
}

function messageFingerprint(
  provider: EmailProviderName,
  message: { fromAddress: string; fromName: string; to: string[]; subject: string; html: string; text: string },
  config: Extract<EmailEnvironment, { enabled: true }>
) {
  const secret = provider === "BREVO" ? config.brevoApiKey : config.resendApiKey;
  if (!secret) throw new Error("EMAIL_PROVIDER_CONFIGURATION");
  return createHmac("sha256", secret)
    .update(JSON.stringify({ provider, templateVersion: CONTACT_NOTIFICATION_TEMPLATE_VERSION, message }))
    .digest("hex");
}

async function tryResendIdempotentReplay(input: {
  prisma: PrismaClient;
  config: EmailEnvironment;
  providers: Partial<Record<EmailProviderName, EmailProviderAdapter>> | null;
  deliveryId: string;
  job: Pick<JobHandlerContext, "jobId" | "lockedBy" | "lockToken">;
  message: { fromAddress: string; fromName: string; to: string[]; subject: string; html: string; text: string };
}): Promise<{ kind: "accepted" } | { kind: "deferred"; runAt: Date } | null> {
  const provider = input.providers?.RESEND;
  if (!input.config.enabled || !provider?.supportsIdempotency) return null;

  const replay = await beginResendIdempotentReplay(input.prisma, {
    deliveryId: input.deliveryId,
    payloadFingerprint: messageFingerprint("RESEND", input.message, input.config),
    job: { id: input.job.jobId, lockedBy: input.job.lockedBy, lockToken: input.job.lockToken }
  });
  if (!replay) return null;
  if (replay.kind === "content_mismatch") {
    workerLog("error", "email_idempotency_content_changed", {
      jobId: input.job.jobId,
      emailDeliveryId: input.deliveryId,
      emailAttemptId: replay.attemptId,
      provider: "RESEND",
      code: "IDEMPOTENCY_CONTENT_CHANGED"
    });
    return { kind: "deferred", runAt: new Date(Date.now() + reconciliationCheckDelayMs) };
  }

  workerLog("info", "email_idempotent_replay_started", {
    jobId: input.job.jobId,
    emailDeliveryId: input.deliveryId,
    emailAttemptId: replay.attemptId,
    provider: "RESEND",
    replayCount: replay.replayCount,
    code: "RESEND_IDEMPOTENCY_WINDOW"
  });
  const startedAt = Date.now();
  let result: Awaited<ReturnType<EmailProviderAdapter["send"]>>;
  try {
    result = await provider.send({ message: input.message, idempotencyKey: replay.idempotencyKey });
  } catch {
    result = { kind: "indeterminate", code: "PROVIDER_TRANSPORT" };
  }
  const durationMs = Date.now() - startedAt;
  const accepted = result.kind === "accepted";
  try {
    const persisted = await finishProviderAttempt(input.prisma, {
      attemptId: replay.attemptId,
      job: { id: input.job.jobId, lockedBy: input.job.lockedBy, lockToken: input.job.lockToken },
      result: accepted ? "accepted" : "indeterminate",
      resultClass: accepted ? "resend_idempotent_replay_accepted" : "resend_idempotent_replay_unresolved",
      ...(result.kind === "accepted"
        ? { externalMessageId: result.messageId }
        : { errorCode: "IDEMPOTENT_REPLAY_UNRESOLVED" }),
      quotaObservation: result.quotaObservation,
      durationMs,
      breakerFailure: result.kind === "indeterminate",
      breakerThreshold: input.config.circuitFailureThreshold,
      breakerCooldownMs: input.config.circuitCooldownMs
    });
    if (!persisted) {
      workerLog("warn", "email_result_write_rejected", {
        jobId: input.job.jobId,
        emailDeliveryId: input.deliveryId,
        emailAttemptId: replay.attemptId,
        provider: "RESEND",
        code: "JOB_LEASE_LOST"
      });
      return { kind: "deferred", runAt: resendReplayRunAt(replay.replayCount) };
    }
  } catch {
    workerLog("error", "email_result_persistence_uncertain", {
      jobId: input.job.jobId,
      emailDeliveryId: input.deliveryId,
      emailAttemptId: replay.attemptId,
      provider: "RESEND",
      code: "RESULT_PERSISTENCE_UNCERTAIN"
    });
    return { kind: "deferred", runAt: resendReplayRunAt(replay.replayCount) };
  }

  logProviderResult({
    jobId: input.job.jobId,
    deliveryId: input.deliveryId,
    attemptId: replay.attemptId,
    provider: "RESEND",
    result: accepted ? "accepted" : "indeterminate",
    code: accepted ? "IDEMPOTENT_REPLAY_ACCEPTED" : "IDEMPOTENT_REPLAY_UNRESOLVED",
    durationMs
  });
  if (accepted) return { kind: "accepted" };
  return { kind: "deferred", runAt: resendReplayRunAt(replay.replayCount) };
}

export function createContactNotificationHandler(input: {
  prisma: PrismaClient;
  config: EmailEnvironment;
  providers: Partial<Record<EmailProviderName, EmailProviderAdapter>> | null;
}) {
  return async function contactNotificationHandler(
    payload: ContactNotificationPayload,
    context: JobHandlerContext
  ): Promise<JobHandlerResult> {
    if (payload.contactRequestId !== (await readJobContactId(input.prisma, context.jobId))) {
      throw new JobExecutionError("permanent", "INVALID_PAYLOAD");
    }
    const contact = await findContact(input.prisma, payload.contactRequestId);
    if (!contact) throw new JobExecutionError("permanent", "PERMANENT_FAILURE");
    const delivery = await getOrCreateDelivery(input.prisma, {
      contactRequestId: contact.id,
      jobId: context.jobId
    });
    if (!delivery) throw new Error("EMAIL_DELIVERY_CREATE_FAILED");

    if (delivery.status === "ACCEPTED" || delivery.status === "FAILED") return { kind: "complete" };
    if (delivery.status === "INDETERMINATE") {
      if (input.config.enabled) {
        const replay = await tryResendIdempotentReplay({
          prisma: input.prisma,
          config: input.config,
          providers: input.providers,
          deliveryId: delivery.id,
          job: { jobId: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
          message: buildEmailMessage(contact, input.config)
        });
        if (replay?.kind === "accepted") return { kind: "complete" };
        if (replay?.kind === "deferred") return deferResult(replay.runAt, "EMAIL_RECONCILIATION_REQUIRED");
      }
      const runAt = new Date(Date.now() + reconciliationCheckDelayMs);
      await scheduleIndeterminateReconciliation(input.prisma, delivery.id,
        { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken }, runAt);
      return deferResult(runAt, "EMAIL_RECONCILIATION_REQUIRED");
    }
    if (!input.config.enabled || !input.providers || Object.keys(input.providers).length === 0) {
      await deferDelivery(input.prisma, delivery.id,
        { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
        "EMAIL_CHANNEL_DISABLED");
      return deferResult(new Date(Date.now() + 30 * 60_000), "EMAIL_CHANNEL_DISABLED");
    }

    const message = buildEmailMessage(contact, input.config);
    const blocked: Array<{ nextAvailableAt: Date }> = [];
    const providers: EmailProviderName[] = ["BREVO", "RESEND"];
    let sawRateLimit = false;

    for (const providerName of providers) {
      const provider = input.providers[providerName];
      if (!provider) {
        continue;
      }
      const reservation = await reserveProviderAttempt(input.prisma, {
        provider: providerName,
        deliveryId: delivery.id,
        job: { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
        payloadFingerprint: messageFingerprint(providerName, message, input.config),
        recipientUnits: message.to.length,
        limits: providerLimits(providerName, input.config),
        probeLeaseMs: input.config.providerTimeoutMs + 120_000
      });

      if (reservation.kind === "accepted" || reservation.kind === "terminal") return { kind: "complete" };
      if (reservation.kind === "lease_lost") {
        return deferResult(new Date(Date.now() + 60_000), "EMAIL_PROVIDER_UNAVAILABLE");
      }
      if (reservation.kind === "indeterminate") {
        const replay = await tryResendIdempotentReplay({
          prisma: input.prisma,
          config: input.config,
          providers: input.providers,
          deliveryId: delivery.id,
          job: { jobId: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
          message
        });
        if (replay?.kind === "accepted") return { kind: "complete" };
        if (replay?.kind === "deferred") return deferResult(replay.runAt, "EMAIL_RECONCILIATION_REQUIRED");
        const runAt = new Date(Date.now() + reconciliationCheckDelayMs);
        await scheduleIndeterminateReconciliation(input.prisma, delivery.id,
          { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken }, runAt);
        return deferResult(runAt, "EMAIL_RECONCILIATION_REQUIRED");
      }
      if (reservation.kind === "quota" || reservation.kind === "circuit") {
        blocked.push({ nextAvailableAt: reservation.nextAvailableAt });
        workerLog("info", reservation.kind === "quota" ? "email_quota_unavailable" : "email_provider_circuit_open", {
          jobId: context.jobId,
          emailDeliveryId: delivery.id,
          provider: providerName,
          nextAvailableAt: reservation.nextAvailableAt.toISOString(),
          code: reservation.kind === "quota" ? "LOCAL_QUOTA_RESERVED" : "CIRCUIT_OPEN"
        });
        continue;
      }

      const started = await startReservedAttempt(input.prisma, {
        attemptId: reservation.attemptId,
        job: { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken }
      });
      if (!started) {
        return deferResult(new Date(Date.now() + 60_000), "EMAIL_PROVIDER_UNAVAILABLE");
      }
      if (context.signal.aborted) {
        await finishProviderAttempt(input.prisma, {
          attemptId: reservation.attemptId,
          job: { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
          result: "rejected",
          resultClass: "cancelled_before_transmission",
          errorCode: "CANCELLED_BEFORE_TRANSMISSION",
          durationMs: 0,
          breakerThreshold: input.config.circuitFailureThreshold,
          breakerCooldownMs: input.config.circuitCooldownMs
        });
        return deferResult(new Date(Date.now() + 60_000), "EMAIL_PROVIDER_UNAVAILABLE");
      }

      workerLog("info", "email_provider_selected", {
        jobId: context.jobId,
        emailDeliveryId: delivery.id,
        emailAttemptId: reservation.attemptId,
        provider: providerName,
        code: providerName === "RESEND" && !input.providers.BREVO ? "BREVO_NOT_CONFIGURED" : "PRIORITY_ORDER"
      });
      const startedAt = Date.now();
      let result: Awaited<ReturnType<EmailProviderAdapter["send"]>>;
      try {
        result = await provider.send({ message, idempotencyKey: reservation.idempotencyKey });
      } catch {
        result = { kind: "indeterminate", code: "PROVIDER_TRANSPORT" };
      }
      const durationMs = Date.now() - startedAt;

      try {
        const persisted = result.kind === "accepted"
          ? await finishProviderAttempt(input.prisma, {
              attemptId: reservation.attemptId,
              job: { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
              result: "accepted",
              resultClass: "provider_accepted",
              externalMessageId: result.messageId,
              quotaObservation: result.quotaObservation,
              durationMs,
              breakerThreshold: input.config.circuitFailureThreshold,
              breakerCooldownMs: input.config.circuitCooldownMs
            })
          : await finishProviderAttempt(input.prisma, {
              attemptId: reservation.attemptId,
              job: { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
              result: result.kind,
              resultClass: result.code,
              errorCode: result.code,
              quotaObservation: result.quotaObservation,
              durationMs,
              breakerFailure: result.kind === "indeterminate",
              providerCooldownMs: Math.max(30_000, providerRetryAt(
                providerName,
                result.code,
                result.kind === "rejected" ? result.retryAfterMs : undefined,
                Date.now()
              ).getTime() - Date.now()),
              breakerThreshold: input.config.circuitFailureThreshold,
              breakerCooldownMs: input.config.circuitCooldownMs
            });
        if (!persisted) {
          workerLog("warn", "email_result_write_rejected", {
            jobId: context.jobId,
            emailDeliveryId: delivery.id,
            emailAttemptId: reservation.attemptId,
            provider: providerName,
            code: "JOB_LEASE_LOST"
          });
          return deferResult(indeterminateRunAt(providerName), "EMAIL_RECONCILIATION_REQUIRED");
        }

        if (result.kind === "accepted") {
          logProviderResult({ jobId: context.jobId, deliveryId: delivery.id, attemptId: reservation.attemptId, provider: providerName, result: "accepted", code: "PROVIDER_ACCEPTED", durationMs });
          return { kind: "complete" };
        }

        const errorCode = result.kind === "rejected" ? result.code : result.code;
        logProviderResult({ jobId: context.jobId, deliveryId: delivery.id, attemptId: reservation.attemptId, provider: providerName, result: result.kind, code: errorCode, durationMs });
      } catch {
        workerLog("error", "email_result_persistence_uncertain", {
          jobId: context.jobId,
          emailDeliveryId: delivery.id,
          emailAttemptId: reservation.attemptId,
          provider: providerName,
          code: "RESULT_PERSISTENCE_UNCERTAIN"
        });
        return deferResult(indeterminateRunAt(providerName), "EMAIL_RECONCILIATION_REQUIRED");
      }

      if (result.kind === "indeterminate") {
        return deferResult(indeterminateRunAt(providerName), "EMAIL_RECONCILIATION_REQUIRED");
      }
      if (result.code === "PROVIDER_REJECTED") {
        return { kind: "complete" };
      }
      if (result.code === "PROVIDER_RATE_LIMIT") {
        sawRateLimit = true;
        blocked.push({ nextAvailableAt: providerRetryAt(providerName, result.code, result.retryAfterMs) });
      } else if (result.code === "PROVIDER_DAILY_QUOTA_EXHAUSTED") {
        blocked.push({ nextAvailableAt: providerRetryAt(providerName, result.code, result.retryAfterMs) });
      } else if (result.code === "PROVIDER_MONTHLY_QUOTA_EXHAUSTED" || result.code === "PROVIDER_QUOTA_EXHAUSTED") {
        blocked.push({ nextAvailableAt: providerRetryAt(providerName, result.code, result.retryAfterMs) });
      }

      workerLog("warn", "email_provider_fallback", {
        jobId: context.jobId,
        emailDeliveryId: delivery.id,
        provider: providerName,
        nextProvider: providerName === "BREVO" && input.providers.RESEND ? "RESEND" : "NONE",
        code: result.code
      });
    }

    await deferDelivery(input.prisma, delivery.id,
      { id: context.jobId, lockedBy: context.lockedBy, lockToken: context.lockToken },
      sawRateLimit ? "PROVIDER_RATE_LIMIT" : "CAPACITY_UNAVAILABLE");
    const runAt = blocked.length > 0
      ? nextProviderTime(blocked)
      : new Date(Date.now() + 15 * 60_000);
    workerLog("info", "email_delivery_deferred", {
      jobId: context.jobId,
      emailDeliveryId: delivery.id,
      nextAvailableAt: runAt.toISOString(),
      code: sawRateLimit ? "PROVIDER_RATE_LIMIT" : "NO_PROVIDER_CAPACITY"
    });
    return deferResult(runAt, sawRateLimit ? "EMAIL_PROVIDER_UNAVAILABLE" : "WAITING_EMAIL_QUOTA");
  };
}

async function readJobContactId(prisma: PrismaClient, jobId: string) {
  const rows = await prisma.$queryRaw<Array<{ contactRequestId: string }>>(Prisma.sql`
    SELECT contact_request_id::text AS "contactRequestId"
    FROM public.jobs WHERE id = ${jobId}::uuid LIMIT 1
  `);
  return rows[0]?.contactRequestId ?? null;
}

export function operationalEmailLimit(provider: EmailProviderName, config: Extract<EmailEnvironment, { enabled: true }>) {
  const limits = providerLimits(provider, config);
  return {
    daily: effectiveLimit(limits.dailyLimit, limits.marginPercent),
    monthly: limits.monthlyLimit === undefined ? null : effectiveLimit(limits.monthlyLimit, limits.marginPercent)
  };
}
