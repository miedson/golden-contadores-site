import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../../generated/prisma/client";
import { getLocalTestDatabaseUrl } from "../../config/test-database-env";
import type { EmailEnvironment } from "../../config/email-env";
import { createContactNotificationHandler } from "./contact-notification-handler";
import type { EmailProviderAdapter, EmailProviderName } from "./providers";

type FixtureJob = {
  contactId: string;
  jobId: string;
  lockToken: string;
  lockedBy: string;
};

const adminUrl = getLocalTestDatabaseUrl("TEST_DATABASE_ADMIN_URL");
const workerUrl = getLocalTestDatabaseUrl("TEST_WORKER_DATABASE_URL");
const admin = adminUrl ? new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl }) }) : null;
const worker = workerUrl ? new PrismaClient({ adapter: new PrismaPg({ connectionString: workerUrl }) }) : null;
const originalConsole = { log: console.log, warn: console.warn, error: console.error };

test.before(() => {
  console.log = () => undefined;
  console.warn = () => undefined;
  console.error = () => undefined;
});

after(async () => {
  console.log = originalConsole.log;
  console.warn = originalConsole.warn;
  console.error = originalConsole.error;
  await Promise.all([admin?.$disconnect(), worker?.$disconnect()]);
});

const operationalConfig: Extract<EmailEnvironment, { enabled: true }> = {
  enabled: true,
  notificationTo: ["ops@example.test"],
  fromAddress: "notifications@example.test",
  fromName: "Golden Contadores",
  brevoApiKey: "test-brevo-key-123456789012345",
  resendApiKey: "re_test_key_123456789012345",
  providerConfigurationIssues: [],
  brevoDailyLimit: 300,
  resendDailyLimit: 100,
  resendMonthlyLimit: 3000,
  quotaMarginPercent: 0,
  providerTimeoutMs: 1000,
  circuitFailureThreshold: 5,
  circuitCooldownMs: 60_000
};

function testProviders(counts: Record<EmailProviderName, number>): Record<EmailProviderName, EmailProviderAdapter> {
  return {
    BREVO: {
      name: "BREVO",
      supportsIdempotency: false,
      async send() {
        counts.BREVO += 1;
        return { kind: "accepted", messageId: `brevo-test-${counts.BREVO}` };
      }
    },
    RESEND: {
      name: "RESEND",
      supportsIdempotency: true,
      async send() {
        counts.RESEND += 1;
        return { kind: "accepted", messageId: `resend-test-${counts.RESEND}` };
      }
    }
  };
}

async function seedJobs(count: number, suffix: string): Promise<FixtureJob[]> {
  if (!admin) throw new Error("TEST_DATABASE_ADMIN_URL é necessária.");
  const fixtures = Array.from({ length: count }, (_, index) => ({
    contactId: randomUUID(),
    jobId: randomUUID(),
    lockToken: randomUUID(),
    lockedBy: `etapa06-test-${suffix}-${index}`,
    index
  }));
  await admin.$executeRaw(Prisma.sql`
    INSERT INTO public.contact_requests (id, name, whatsapp, subject, source)
    VALUES ${Prisma.join(fixtures.map((item) => Prisma.sql`
      (${item.contactId}::uuid, ${`Contato Sintético ${suffix} ${item.index}`},
       ${`+55119${String(item.index + 1).padStart(8, "0")}`}, 'Solicitação sintética',
       'other'::public.contact_request_source)
    `))}
  `);
  await admin.$executeRaw(Prisma.sql`
    INSERT INTO public.jobs
      (id, job_type, status, payload, contact_request_id, idempotency_key,
       attempts, max_attempts, run_at, locked_at, locked_until, locked_by, lock_token)
    VALUES ${Prisma.join(fixtures.map((item) => Prisma.sql`
      (${item.jobId}::uuid, 'CONTACT_NOTIFICATION'::public.job_type,
       'PROCESSING'::public.job_status,
       ${JSON.stringify({ contactRequestId: item.contactId })}::jsonb,
       ${item.contactId}::uuid, ${`etapa06-${suffix}-${item.index}-${item.jobId}`},
       1, 5, clock_timestamp(), clock_timestamp(), clock_timestamp() + INTERVAL '2 hours',
       ${item.lockedBy}, ${item.lockToken}::uuid)
    `))}
  `);
  return fixtures.map(({ contactId, jobId, lockToken, lockedBy }) => ({ contactId, jobId, lockToken, lockedBy }));
}

async function cleanup(fixtures: FixtureJob[]) {
  if (!admin || fixtures.length === 0) return;
  const jobIds = Prisma.join(fixtures.map((item) => Prisma.sql`${item.jobId}::uuid`));
  const reservations = await admin.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT reservation.id::text AS id
    FROM public.email_quota_reservations AS reservation
    JOIN public.email_delivery_attempts AS attempt ON attempt.quota_reservation_id = reservation.id
    JOIN public.email_deliveries AS delivery ON delivery.id = attempt.delivery_id
    WHERE delivery.job_id IN (${jobIds})
  `);
  await admin.$executeRaw(Prisma.sql`
    DELETE FROM public.email_delivery_attempts
    WHERE delivery_id IN (
      SELECT id FROM public.email_deliveries WHERE job_id IN (${jobIds})
    )
  `);
  await admin.$executeRaw(Prisma.sql`
    DELETE FROM public.email_deliveries WHERE job_id IN (${jobIds})
  `);
  if (reservations.length > 0) {
    await admin.$executeRaw(Prisma.sql`
      DELETE FROM public.email_quota_reservations
      WHERE id IN (${Prisma.join(reservations.map((item) => Prisma.sql`${item.id}::uuid`))})
    `);
  }
  await admin.$executeRaw(Prisma.sql`
    DELETE FROM public.jobs WHERE id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.jobId}::uuid`))})
  `);
  await admin.$executeRaw(Prisma.sql`
    DELETE FROM public.contact_requests WHERE id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
  `);
}

async function resetProviderState() {
  if (!admin) throw new Error("TEST_DATABASE_ADMIN_URL é necessária.");
  await admin.$executeRaw`
    UPDATE public.email_provider_state
    SET circuit_state = 'CLOSED'::public.email_circuit_state,
        consecutive_errors = 0, last_error_code = NULL,
        observed_daily_quota = NULL, daily_quota_observed_at = NULL,
        observed_monthly_quota = NULL, monthly_quota_observed_at = NULL,
        open_until = NULL, probe_lease_until = NULL, updated_at = clock_timestamp()
  `;
}

function handlerFor(config: Extract<EmailEnvironment, { enabled: true }>, counts: Record<EmailProviderName, number>) {
  if (!worker) throw new Error("TEST_WORKER_DATABASE_URL é necessária.");
  return createContactNotificationHandler({ prisma: worker, config, providers: testProviders(counts) });
}

async function execute(handler: ReturnType<typeof createContactNotificationHandler>, fixture: FixtureJob) {
  return handler({ contactRequestId: fixture.contactId }, {
    jobId: fixture.jobId,
    attempt: 1,
    workerId: fixture.lockedBy,
    lockedBy: fixture.lockedBy,
    lockToken: fixture.lockToken,
    signal: new AbortController().signal
  });
}

test("450 synthetic notifications respect Brevo priority, Resend fallback, and resume after renewal", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(450, randomUUID());
  try {
    await resetProviderState();
    const counts = { BREVO: 0, RESEND: 0 };
    const handler = handlerFor(operationalConfig, counts);
    const results: Array<{ kind: string }> = [];
    for (let index = 0; index < fixtures.length; index += 3) {
      const batch = fixtures.slice(index, index + 3);
      results.push(...await Promise.all(batch.map((fixture) => execute(handler, fixture))));
    }

    assert.deepEqual(counts, { BREVO: 300, RESEND: 100 });
    assert.equal(results.filter((result) => result.kind === "deferred").length, 50);
    const [summary] = await worker!.$queryRaw<Array<{ deliveries: number; accepted: number; waiting: number; attempts: number; brevo: number; resend: number }>>`
      SELECT
        count(DISTINCT delivery.id)::int AS deliveries,
        count(*) FILTER (WHERE delivery.status = 'ACCEPTED')::int AS accepted,
        count(*) FILTER (WHERE delivery.status = 'WAITING_QUOTA')::int AS waiting,
        (SELECT count(*)::int FROM public.email_delivery_attempts AS attempt
         JOIN public.email_deliveries AS item ON item.id = attempt.delivery_id
         WHERE item.contact_request_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})) AS attempts,
        count(*) FILTER (WHERE delivery.status = 'ACCEPTED' AND delivery.provider = 'BREVO')::int AS brevo,
        count(*) FILTER (WHERE delivery.status = 'ACCEPTED' AND delivery.provider = 'RESEND')::int AS resend
      FROM public.email_deliveries AS delivery
      WHERE delivery.contact_request_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
    `;
    assert.deepEqual(summary, { deliveries: 450, accepted: 400, waiting: 50, attempts: 400, brevo: 300, resend: 100 });
    const deferredFixtures = fixtures.filter((_, index) => results[index]?.kind === "deferred");
    assert.equal(deferredFixtures.length, 50);
    const waitingBeforeResume = await worker!.$queryRaw<Array<{ id: string; status: string }>>(Prisma.sql`
      SELECT id::text AS id, status::text AS status
      FROM public.email_deliveries
      WHERE contact_request_id IN (${Prisma.join(deferredFixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
      ORDER BY contact_request_id
    `);
    assert.equal(waitingBeforeResume.length, 50);
    assert.ok(waitingBeforeResume.every((delivery) => delivery.status === "WAITING_QUOTA"));

    await admin!.$executeRaw(Prisma.sql`
      UPDATE public.email_quota_reservations AS reservation
      SET created_at = clock_timestamp() - INTERVAL '25 hours', updated_at = clock_timestamp()
      FROM public.email_delivery_attempts AS attempt
      JOIN public.email_deliveries AS delivery ON delivery.id = attempt.delivery_id
      WHERE reservation.id = attempt.quota_reservation_id
        AND attempt.provider = 'BREVO'::public.email_provider
        AND delivery.contact_request_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
    `);
    const restartedHandler = handlerFor(operationalConfig, counts);
    const resumed = await Promise.all(deferredFixtures.map((fixture) => execute(restartedHandler, fixture)));
    assert.equal(resumed.filter((result) => result.kind === "complete").length, 50);
    assert.deepEqual(counts, { BREVO: 350, RESEND: 100 });
    const deliveriesAfterResume = await worker!.$queryRaw<Array<{ id: string; status: string }>>(Prisma.sql`
      SELECT id::text AS id, status::text AS status
      FROM public.email_deliveries
      WHERE contact_request_id IN (${Prisma.join(deferredFixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
      ORDER BY contact_request_id
    `);
    assert.deepEqual(deliveriesAfterResume.map((delivery) => delivery.id), waitingBeforeResume.map((delivery) => delivery.id));
    assert.ok(deliveriesAfterResume.every((delivery) => delivery.status === "ACCEPTED"));
    const [finalSummary] = await worker!.$queryRaw<Array<{ deliveries: number; accepted: number; attempts: number; brevo: number; resend: number }>>`
      SELECT
        count(DISTINCT delivery.id)::int AS deliveries,
        count(*) FILTER (WHERE delivery.status = 'ACCEPTED')::int AS accepted,
        (SELECT count(*)::int FROM public.email_delivery_attempts AS attempt
         JOIN public.email_deliveries AS item ON item.id = attempt.delivery_id
         WHERE item.contact_request_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})) AS attempts,
        count(*) FILTER (WHERE delivery.status = 'ACCEPTED' AND delivery.provider = 'BREVO')::int AS brevo,
        count(*) FILTER (WHERE delivery.status = 'ACCEPTED' AND delivery.provider = 'RESEND')::int AS resend
      FROM public.email_deliveries AS delivery
      WHERE delivery.contact_request_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
    `;
    assert.deepEqual(finalSummary, { deliveries: 450, accepted: 450, attempts: 450, brevo: 350, resend: 100 });
  } finally {
    await cleanup(fixtures);
  }
});

test("concurrent workers reserve only one monthly Resend unit and safely use it after renewal", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(20, randomUUID());
  try {
    await resetProviderState();
    const counts = { BREVO: 0, RESEND: 0 };
    const config = { ...operationalConfig, brevoDailyLimit: 1, resendDailyLimit: 20, resendMonthlyLimit: 1 };
    const handler = handlerFor(config, counts);
    const results = await Promise.all(fixtures.map((fixture) => execute(handler, fixture)));
    assert.deepEqual(counts, { BREVO: 1, RESEND: 1 });
    assert.equal(results.filter((result) => result.kind === "deferred").length, 18);
    const deferredFixture = fixtures[results.findIndex((result) => result.kind === "deferred")];
    assert.ok(deferredFixture);

    await admin!.$executeRaw(Prisma.sql`
      UPDATE public.email_quota_reservations AS reservation
      SET created_at = clock_timestamp() - INTERVAL '31 days', updated_at = clock_timestamp()
      FROM public.email_delivery_attempts AS attempt
      JOIN public.email_deliveries AS delivery ON delivery.id = attempt.delivery_id
      WHERE reservation.id = attempt.quota_reservation_id
        AND attempt.provider = 'RESEND'::public.email_provider
        AND delivery.contact_request_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
    `);
    const stillWithinConservativeWindow = await execute(handler, deferredFixture);
    assert.equal(stillWithinConservativeWindow.kind, "deferred");
    assert.deepEqual(counts, { BREVO: 1, RESEND: 1 });

    await admin!.$executeRaw(Prisma.sql`
      UPDATE public.email_quota_reservations AS reservation
      SET created_at = clock_timestamp() - INTERVAL '33 days', updated_at = clock_timestamp()
      FROM public.email_delivery_attempts AS attempt
      JOIN public.email_deliveries AS delivery ON delivery.id = attempt.delivery_id
      WHERE reservation.id = attempt.quota_reservation_id
        AND attempt.provider = 'RESEND'::public.email_provider
        AND delivery.contact_request_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.contactId}::uuid`))})
    `);
    const resumed = await execute(handler, deferredFixture);
    assert.deepEqual(resumed, { kind: "complete" });
    assert.deepEqual(counts, { BREVO: 1, RESEND: 2 });
  } finally {
    await cleanup(fixtures);
  }
});

test("an indeterminate Resend send reuses its persisted idempotency key without provider fallback", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(1, randomUUID());
  try {
    await resetProviderState();
    const counts = { BREVO: 0, RESEND: 0 };
    const resendKeys: string[] = [];
    const providers: Record<EmailProviderName, EmailProviderAdapter> = {
      BREVO: {
        name: "BREVO",
        supportsIdempotency: false,
        async send() {
          counts.BREVO += 1;
          return { kind: "rejected", code: "PROVIDER_CONFIGURATION" };
        }
      },
      RESEND: {
        name: "RESEND",
        supportsIdempotency: true,
        async send({ idempotencyKey }) {
          counts.RESEND += 1;
          resendKeys.push(idempotencyKey);
          return counts.RESEND < 3
            ? { kind: "indeterminate", code: "PROVIDER_TIMEOUT" }
            : { kind: "accepted", messageId: "synthetic-resend-accepted" };
        }
      }
    };
    const handler = createContactNotificationHandler({
      prisma: worker!,
      config: operationalConfig,
      providers
    });
    const firstStartedAt = Date.now();
    const first = await execute(handler, fixtures[0]!);
    if (first.kind !== "deferred") assert.fail("A primeira tentativa indeterminada deve ser reagendada.");
    assert.ok(first.runAt.getTime() - firstStartedAt >= 4 * 60_000);
    assert.ok(first.runAt.getTime() - firstStartedAt <= 6 * 60_000);
    const [firstReconciliation] = await worker!.$queryRaw<Array<{ delayMs: number }>>`
      SELECT CEIL(EXTRACT(EPOCH FROM (reconciliation_at - clock_timestamp())) * 1000)::int AS "delayMs"
      FROM public.email_deliveries WHERE job_id = ${fixtures[0]!.jobId}::uuid
    `;
    assert.ok(firstReconciliation!.delayMs >= 4 * 60_000 && firstReconciliation!.delayMs <= 6 * 60_000);
    const secondStartedAt = Date.now();
    const second = await execute(handler, fixtures[0]!);
    if (second.kind !== "deferred") assert.fail("A primeira repetição indeterminada deve ser reagendada.");
    assert.ok(second.runAt.getTime() - secondStartedAt >= 4 * 60_000);
    assert.ok(second.runAt.getTime() - secondStartedAt <= 6 * 60_000);
    const [secondReconciliation] = await worker!.$queryRaw<Array<{ delayMs: number }>>`
      SELECT CEIL(EXTRACT(EPOCH FROM (reconciliation_at - clock_timestamp())) * 1000)::int AS "delayMs"
      FROM public.email_deliveries WHERE job_id = ${fixtures[0]!.jobId}::uuid
    `;
    assert.ok(secondReconciliation!.delayMs >= 4 * 60_000 && secondReconciliation!.delayMs <= 6 * 60_000);
    assert.deepEqual(await execute(handler, fixtures[0]!), { kind: "complete" });
    assert.deepEqual(counts, { BREVO: 1, RESEND: 3 });
    assert.equal(resendKeys[0], resendKeys[1]);

    const [delivery] = await worker!.$queryRaw<Array<{ id: string; reconciliationAt: Date | null }>>`
      SELECT id::text AS id, reconciliation_at AS "reconciliationAt"
      FROM public.email_deliveries WHERE job_id = ${fixtures[0]!.jobId}::uuid
    `;
    assert.equal(delivery!.reconciliationAt, null);
    const attempts = await worker!.$queryRaw<Array<{ provider: string; attemptNumber: number; replayCount: number; status: string }>>`
      SELECT provider::text AS provider, attempt_number AS "attemptNumber",
        replay_count AS "replayCount", status::text AS status
      FROM public.email_delivery_attempts WHERE delivery_id = ${delivery!.id}::uuid
      ORDER BY attempt_number
    `;
    assert.deepEqual(attempts.map(({ provider, replayCount, status }) => ({ provider, replayCount, status })), [
      { provider: "BREVO", replayCount: 0, status: "REJECTED" },
      { provider: "RESEND", replayCount: 2, status: "ACCEPTED" }
    ]);
  } finally {
    await cleanup(fixtures);
  }
});

test("an indeterminate Resend send is not replayed after notification content changes", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(1, randomUUID());
  try {
    await resetProviderState();
    const counts = { BREVO: 0, RESEND: 0 };
    const providers: Record<EmailProviderName, EmailProviderAdapter> = {
      BREVO: {
        name: "BREVO",
        supportsIdempotency: false,
        async send() {
          counts.BREVO += 1;
          return { kind: "rejected", code: "PROVIDER_CONFIGURATION" };
        }
      },
      RESEND: {
        name: "RESEND",
        supportsIdempotency: true,
        async send() {
          counts.RESEND += 1;
          return { kind: "indeterminate", code: "PROVIDER_TIMEOUT" };
        }
      }
    };
    const handler = createContactNotificationHandler({ prisma: worker!, config: operationalConfig, providers });
    assert.equal((await execute(handler, fixtures[0]!)).kind, "deferred");
    await admin!.$executeRaw(Prisma.sql`
      UPDATE public.contact_requests SET name = 'Nome atualizado após timeout'
      WHERE id = ${fixtures[0]!.contactId}::uuid
    `);

    assert.equal((await execute(handler, fixtures[0]!)).kind, "deferred");
    assert.deepEqual(counts, { BREVO: 1, RESEND: 1 });
    const [result] = await worker!.$queryRaw<Array<{
      deliveryStatus: string;
      deliveryError: string | null;
      attemptStatus: string;
      attemptError: string | null;
      fingerprint: string;
    }>>`
      SELECT delivery.status::text AS "deliveryStatus", delivery.last_error_code AS "deliveryError",
        attempt.status::text AS "attemptStatus", attempt.error_code AS "attemptError",
        attempt.payload_fingerprint AS fingerprint
      FROM public.email_deliveries AS delivery
      JOIN public.email_delivery_attempts AS attempt ON attempt.delivery_id = delivery.id
      WHERE delivery.job_id = ${fixtures[0]!.jobId}::uuid
        AND attempt.provider = 'RESEND'::public.email_provider
    `;
    assert.equal(result!.deliveryStatus, "INDETERMINATE");
    assert.equal(result!.deliveryError, "IDEMPOTENCY_CONTENT_CHANGED");
    assert.equal(result!.attemptStatus, "INDETERMINATE");
    assert.equal(result!.attemptError, "IDEMPOTENCY_CONTENT_CHANGED");
    assert.match(result!.fingerprint, /^[0-9a-f]{64}$/);
  } finally {
    await cleanup(fixtures);
  }
});

test("explicit provider quota rejections cool down across the notification backlog", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(3, randomUUID());
  try {
    await resetProviderState();
    const counts = { BREVO: 0, RESEND: 0 };
    const providers: Record<EmailProviderName, EmailProviderAdapter> = {
      BREVO: {
        name: "BREVO",
        supportsIdempotency: false,
        async send() {
          counts.BREVO += 1;
          return { kind: "rejected", code: "PROVIDER_QUOTA_EXHAUSTED" };
        }
      },
      RESEND: {
        name: "RESEND",
        supportsIdempotency: true,
        async send() {
          counts.RESEND += 1;
          return { kind: "rejected", code: "PROVIDER_DAILY_QUOTA_EXHAUSTED" };
        }
      }
    };
    const handler = createContactNotificationHandler({ prisma: worker!, config: operationalConfig, providers });
    const firstResult = await execute(handler, fixtures[0]!);
    const remainingResults = await Promise.all(fixtures.slice(1).map((fixture) => execute(handler, fixture)));
    const results = [firstResult, ...remainingResults];
    assert.ok(results.every((result) => result.kind === "deferred"));
    const [brevoState] = await worker!.$queryRaw<Array<{ remainingSeconds: number }>>`
      SELECT EXTRACT(EPOCH FROM (open_until - clock_timestamp()))::int AS "remainingSeconds"
      FROM public.email_provider_state
      WHERE provider = 'BREVO'::public.email_provider
    `;
    assert.ok(brevoState!.remainingSeconds <= 24 * 60 * 60);
    assert.ok(brevoState!.remainingSeconds > 0);
    const deliveries = await worker!.$queryRaw<Array<{ status: string; attemptCount: number }>>(Prisma.sql`
      SELECT delivery.status::text AS status, count(attempt.id)::int AS "attemptCount"
      FROM public.email_deliveries AS delivery
      LEFT JOIN public.email_delivery_attempts AS attempt ON attempt.delivery_id = delivery.id
      WHERE delivery.job_id IN (${Prisma.join(fixtures.map((item) => Prisma.sql`${item.jobId}::uuid`))})
      GROUP BY delivery.id
    `);
    assert.deepEqual(counts, { BREVO: 1, RESEND: 1 });
    assert.equal(deliveries.length, 3);
    assert.ok(deliveries.every((delivery) => delivery.status === "WAITING_QUOTA"));
    assert.deepEqual(deliveries.map((delivery) => delivery.attemptCount).sort((a, b) => a - b), [0, 0, 2]);
  } finally {
    await cleanup(fixtures);
  }
});

test("circuit breaker skips open Brevo and allows only one half-open probe at a time", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(3, randomUUID());
  try {
    await resetProviderState();
    await admin!.$executeRaw`
      UPDATE public.email_provider_state
      SET circuit_state = 'OPEN'::public.email_circuit_state,
          open_until = clock_timestamp() + INTERVAL '1 hour',
          probe_lease_until = NULL
      WHERE provider = 'BREVO'::public.email_provider
    `;
    const counts = { BREVO: 0, RESEND: 0 };
    const openCircuitResult = await execute(handlerFor(operationalConfig, counts), fixtures[0]!);
    assert.deepEqual(openCircuitResult, { kind: "complete" });
    assert.deepEqual(counts, { BREVO: 0, RESEND: 1 });

    await resetProviderState();
    await admin!.$executeRaw`
      UPDATE public.email_provider_state
      SET circuit_state = 'OPEN'::public.email_circuit_state,
          open_until = clock_timestamp() - INTERVAL '1 second',
          probe_lease_until = NULL
      WHERE provider = 'BREVO'::public.email_provider
    `;
    let signalProbeStarted!: () => void;
    const probeStarted = new Promise<void>((resolve) => { signalProbeStarted = resolve; });
    let releaseProbe!: () => void;
    const blockedProbe = new Promise<void>((resolve) => { releaseProbe = resolve; });
    const providers: Record<EmailProviderName, EmailProviderAdapter> = {
      BREVO: {
        name: "BREVO",
        supportsIdempotency: false,
        async send() {
          counts.BREVO += 1;
          signalProbeStarted();
          await blockedProbe;
          return { kind: "accepted", messageId: "synthetic-brevo-probe" };
        }
      },
      RESEND: {
        name: "RESEND",
        supportsIdempotency: true,
        async send() {
          counts.RESEND += 1;
          return { kind: "accepted", messageId: `synthetic-resend-${counts.RESEND}` };
        }
      }
    };
    const handler = createContactNotificationHandler({ prisma: worker!, config: operationalConfig, providers });
    const probe = execute(handler, fixtures[1]!);
    await probeStarted;
    const concurrent = await execute(handler, fixtures[2]!);
    assert.deepEqual(concurrent, { kind: "complete" });
    assert.deepEqual(counts, { BREVO: 1, RESEND: 2 });
    releaseProbe();
    assert.deepEqual(await probe, { kind: "complete" });
    const [circuit] = await worker!.$queryRaw<Array<{ state: string; consecutiveErrors: number }>>`
      SELECT circuit_state::text AS state, consecutive_errors AS "consecutiveErrors"
      FROM public.email_provider_state WHERE provider = 'BREVO'::public.email_provider
    `;
    assert.deepEqual(circuit, { state: "CLOSED", consecutiveErrors: 0 });
  } finally {
    await cleanup(fixtures);
  }
});

test("a worker that loses its lease cannot persist an older provider result", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(1, randomUUID());
  try {
    await resetProviderState();
    const counts = { BREVO: 0, RESEND: 0 };
    let signalStarted!: () => void;
    const started = new Promise<void>((resolve) => { signalStarted = resolve; });
    let resolveSend!: () => void;
    const pendingSend = new Promise<void>((resolve) => { resolveSend = resolve; });
    const providers: Record<EmailProviderName, EmailProviderAdapter> = {
      BREVO: {
        name: "BREVO",
        supportsIdempotency: false,
        async send() {
          counts.BREVO += 1;
          signalStarted();
          await pendingSend;
          return { kind: "accepted", messageId: "synthetic-late-acceptance" };
        }
      },
      RESEND: {
        name: "RESEND",
        supportsIdempotency: true,
        async send() {
          counts.RESEND += 1;
          return { kind: "accepted", messageId: "unexpected-fallback" };
        }
      }
    };
    const handler = createContactNotificationHandler({ prisma: worker!, config: operationalConfig, providers });
    const oldWorker = execute(handler, fixtures[0]!);
    await started;
    const replacementToken = randomUUID();
    await admin!.$transaction(async (transaction) => {
      await transaction.$executeRaw`
        UPDATE public.jobs
        SET status = 'PENDING'::public.job_status,
            locked_at = NULL, locked_until = NULL, locked_by = NULL, lock_token = NULL,
            run_at = clock_timestamp(), updated_at = clock_timestamp()
        WHERE id = ${fixtures[0]!.jobId}::uuid
          AND status = 'PROCESSING'::public.job_status
      `;
      await transaction.$executeRaw`
        UPDATE public.jobs
        SET status = 'PROCESSING'::public.job_status,
            attempts = attempts + 1,
            locked_at = clock_timestamp(),
            locked_until = clock_timestamp() + INTERVAL '2 hours',
            locked_by = 'replacement-worker',
            lock_token = ${replacementToken}::uuid,
            updated_at = clock_timestamp()
        WHERE id = ${fixtures[0]!.jobId}::uuid
          AND status = 'PENDING'::public.job_status
      `;
    });
    resolveSend();
    assert.equal((await oldWorker).kind, "deferred");
    const [beforeRecovery] = await worker!.$queryRaw<Array<{ deliveryStatus: string; attemptStatus: string; messageId: string | null }>>`
      SELECT delivery.status::text AS "deliveryStatus", attempt.status::text AS "attemptStatus",
        attempt.external_message_id AS "messageId"
      FROM public.email_deliveries AS delivery
      JOIN public.email_delivery_attempts AS attempt ON attempt.delivery_id = delivery.id
      WHERE delivery.job_id = ${fixtures[0]!.jobId}::uuid
    `;
    assert.deepEqual(beforeRecovery, { deliveryStatus: "PROCESSING", attemptStatus: "STARTED", messageId: null });

    const recovered = await handler({ contactRequestId: fixtures[0]!.contactId }, {
      jobId: fixtures[0]!.jobId,
      attempt: 2,
      workerId: "replacement-worker",
      lockedBy: "replacement-worker",
      lockToken: replacementToken,
      signal: new AbortController().signal
    });
    assert.equal(recovered.kind, "deferred");
    assert.deepEqual(counts, { BREVO: 1, RESEND: 0 });
    const [afterRecovery] = await worker!.$queryRaw<Array<{ deliveryStatus: string; attemptStatus: string }>>`
      SELECT delivery.status::text AS "deliveryStatus", attempt.status::text AS "attemptStatus"
      FROM public.email_deliveries AS delivery
      JOIN public.email_delivery_attempts AS attempt ON attempt.delivery_id = delivery.id
      WHERE delivery.job_id = ${fixtures[0]!.jobId}::uuid
    `;
    assert.deepEqual(afterRecovery, { deliveryStatus: "INDETERMINATE", attemptStatus: "INDETERMINATE" });
  } finally {
    await cleanup(fixtures);
  }
});

test("an expired Resend idempotency window stays indeterminate and never falls back", {
  skip: !admin || !worker
}, async () => {
  const fixtures = await seedJobs(1, randomUUID());
  try {
    await resetProviderState();
    const counts = { BREVO: 0, RESEND: 0 };
    const providers: Record<EmailProviderName, EmailProviderAdapter> = {
      BREVO: {
        name: "BREVO",
        supportsIdempotency: false,
        async send() {
          counts.BREVO += 1;
          return { kind: "rejected", code: "PROVIDER_CONFIGURATION" };
        }
      },
      RESEND: {
        name: "RESEND",
        supportsIdempotency: true,
        async send() {
          counts.RESEND += 1;
          return { kind: "indeterminate", code: "PROVIDER_TIMEOUT" };
        }
      }
    };
    const handler = createContactNotificationHandler({ prisma: worker!, config: operationalConfig, providers });
    assert.equal((await execute(handler, fixtures[0]!)).kind, "deferred");
    await admin!.$executeRaw`
      UPDATE public.email_delivery_attempts AS attempt
      SET started_at = clock_timestamp() - INTERVAL '24 hours'
      FROM public.email_deliveries AS delivery
      WHERE attempt.delivery_id = delivery.id
        AND delivery.job_id = ${fixtures[0]!.jobId}::uuid
        AND attempt.provider = 'RESEND'::public.email_provider
    `;
    assert.equal((await execute(handler, fixtures[0]!)).kind, "deferred");
    assert.deepEqual(counts, { BREVO: 1, RESEND: 1 });
    const [delivery] = await worker!.$queryRaw<Array<{ status: string }>>`
      SELECT status::text AS status FROM public.email_deliveries WHERE job_id = ${fixtures[0]!.jobId}::uuid
    `;
    assert.deepEqual(delivery, { status: "INDETERMINATE" });
  } finally {
    await cleanup(fixtures);
  }
});
