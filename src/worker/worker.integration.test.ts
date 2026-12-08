import "dotenv/config";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { after, test, type TestContext } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import { readWorkerEnvironment } from "../config/worker-env";
import { createPrismaClient } from "../database/prisma-client";
import { getPrismaClient } from "../database/prisma";
import {
  JobExecutionError,
  jobRegistry,
  type JobHandler,
  type JobRegistry
} from "../modules/jobs/job-contract";
import { enqueueJob } from "../modules/jobs/job-persistence";
import { completeJob, claimJobs, nextEligibleDelayMs, recordJobFailure, renewLease } from "./queue-store";
import { WorkerHealth } from "./health";
import { JobNotificationListener } from "./listener";
import { createJobProcessor } from "./processor";
import { JobScheduler } from "./scheduler";
import { createWorkerJobRegistry } from "./job-registry";

const adminUrl = process.env.TEST_DATABASE_ADMIN_URL;
const workerUrl = process.env.TEST_WORKER_DATABASE_URL;
if (!adminUrl || !workerUrl) {
  throw new Error("TEST_DATABASE_ADMIN_URL e TEST_WORKER_DATABASE_URL são necessárias para a integração do worker.");
}

const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl, max: 2 }) });
const web = getPrismaClient();

after(async () => {
  await Promise.all([admin.$disconnect(), web.$disconnect()]);
});

function config(overrides: Partial<{
  concurrency: number;
  pollIntervalMs: number;
  leaseDurationMs: number;
  leaseRenewIntervalMs: number;
  maxAttempts: number;
  retryBaseDelayMs: number;
  retryMaxDelayMs: number;
  shutdownTimeoutMs: number;
}> = {}) {
  return readWorkerEnvironment({
    WORKER_DATABASE_URL: workerUrl!,
    WORKER_CONCURRENCY: String(overrides.concurrency ?? 2),
    WORKER_POLL_INTERVAL_MS: String(overrides.pollIntervalMs ?? 200),
    WORKER_LEASE_DURATION_MS: String(overrides.leaseDurationMs ?? 120_000),
    WORKER_LEASE_RENEW_INTERVAL_MS: String(overrides.leaseRenewIntervalMs ?? 30_000),
    WORKER_MAX_ATTEMPTS: String(overrides.maxAttempts ?? 5),
    WORKER_RETRY_BASE_DELAY_MS: String(overrides.retryBaseDelayMs ?? 100),
    WORKER_RETRY_MAX_DELAY_MS: String(overrides.retryMaxDelayMs ?? 900_000),
    WORKER_SHUTDOWN_TIMEOUT_MS: String(overrides.shutdownTimeoutMs ?? 1_000)
  });
}

function registryFor(handler: JobHandler<unknown>, timeoutMs = 5_000): JobRegistry {
  return {
    CONTACT_NOTIFICATION: {
      ...jobRegistry.CONTACT_NOTIFICATION,
      enabled: true,
      handler,
      timeoutMs
    },
    GOOGLE_REVIEWS_SYNC: {
      ...jobRegistry.GOOGLE_REVIEWS_SYNC,
      enabled: false,
      handler: null
    }
  };
}

function trackRows(testContext: TestContext, prisma: PrismaClient) {
  const contactIds: string[] = [];
  const jobIds: string[] = [];
  const emailDeliveryIds: string[] = [];
  const emailReservationIds: string[] = [];
  testContext.after(async () => {
    if (emailDeliveryIds.length) {
      await admin.$executeRaw`DELETE FROM public.email_delivery_attempts WHERE delivery_id = ANY(${emailDeliveryIds}::uuid[])`;
      await admin.$executeRaw`DELETE FROM public.email_deliveries WHERE id = ANY(${emailDeliveryIds}::uuid[])`;
    }
    if (emailReservationIds.length) {
      await admin.$executeRaw`DELETE FROM public.email_quota_reservations WHERE id = ANY(${emailReservationIds}::uuid[])`;
    }
    if (jobIds.length) await admin.job.deleteMany({ where: { id: { in: jobIds } } });
    if (contactIds.length) await admin.contactRequest.deleteMany({ where: { id: { in: contactIds } } });
    await prisma.$disconnect();
  });
  return { contactIds, jobIds, emailDeliveryIds, emailReservationIds };
}

async function createContact(contactIds: string[]) {
  const rows = await admin.$queryRaw<Array<{ id: string }>>`
    INSERT INTO public.contact_requests (name, whatsapp, subject, source)
    VALUES ('Contato de Teste', '+5598981234567', 'Fila sintética', 'other')
    RETURNING id::text AS id
  `;
  const id = rows[0]!.id;
  contactIds.push(id);
  return id;
}

async function createTask(contactIds: string[], jobIds: string[], maxAttempts = 5) {
  const contactRequestId = await createContact(contactIds);
  const job = await admin.job.create({
    data: {
      jobType: "CONTACT_NOTIFICATION",
      payload: { contactRequestId },
      contactRequestId,
      maxAttempts,
      idempotencyKey: randomUUID()
    }
  });
  jobIds.push(job.id);
  return job;
}

async function waitFor(predicate: () => Promise<boolean>, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.fail("A condição do teste de integração não foi satisfeita no prazo.");
}

async function withTimeout<T>(work: Promise<T>, timeoutMs: number, message: string) {
  let timer: NodeJS.Timeout | null = null;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function createWorkerDb() {
  return createPrismaClient(workerUrl!);
}

test("LISTEN, startup scan, NOTIFY and periodic polling all use persisted task data", async (testContext) => {
  const prisma = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prisma);
  const seenContactIds: string[] = [];
  const handlerStartedAt = new Map<string, number>();
  const testRegistry = registryFor(async (payload) => {
    const contactRequestId = (payload as { contactRequestId: string }).contactRequestId;
    seenContactIds.push(contactRequestId);
    handlerStartedAt.set(contactRequestId, performance.now());
  });
  const workerId = `listener-test:${randomUUID().slice(0, 8)}`;
  const workerConfig = config({ pollIntervalMs: 200 });
  const health = new WorkerHealth(`/tmp/golden-worker-test-${randomUUID()}.json`);
  const scheduler = new JobScheduler({
    prisma,
    registry: testRegistry,
    config: workerConfig,
    workerId,
    health,
    execute: createJobProcessor({ prisma, registry: testRegistry, config: workerConfig, workerId })
  });
  const listener = new JobNotificationListener(workerUrl!, () => scheduler.requestSearch(), (connected) => health.setDatabaseConnected(connected), workerId);

  await createTask(contactIds, jobIds); // Created before LISTEN is registered.
  const startedAt = Date.now();
  await listener.start();
  scheduler.start();

  try {
    await waitFor(async () => (await admin.job.count({ where: { id: jobIds[0], status: "COMPLETED" } })) === 1);
    assert.deepEqual(seenContactIds, [contactIds[0]]);

    const notifiedRequest = await createContact(contactIds);
    const notifyEnqueuedAt = performance.now();
    const notified = await enqueueJob(web, {
      type: "CONTACT_NOTIFICATION",
      payload: { contactRequestId: notifiedRequest },
      idempotencyKey: randomUUID()
    });
    jobIds.push(notified.id);
    await waitFor(async () => (await admin.job.findUnique({ where: { id: notified.id } }))?.status === "COMPLETED");
    assert.ok(Date.now() - startedAt < 5_000);
    assert.ok(seenContactIds.includes(notifiedRequest));
    const notifyLatencyMs = handlerStartedAt.get(notifiedRequest)! - notifyEnqueuedAt;
    assert.ok(notifyLatencyMs >= 0 && notifyLatencyMs < 1_000);
    console.info(JSON.stringify({ event: "queue_latency_measurement", mechanism: "notify", milliseconds: Math.round(notifyLatencyMs * 100) / 100 }));

    const pollEnqueuedAt = performance.now();
    const polledTask = await createTask(contactIds, jobIds); // Admin insert emits no NOTIFY.
    const polledContactRequestId = polledTask.contactRequestId;
    assert.ok(polledContactRequestId);
    await waitFor(async () => (await admin.job.findUnique({ where: { id: polledTask.id } }))?.status === "COMPLETED");
    assert.ok(seenContactIds.includes(polledContactRequestId));
    const pollLatencyMs = handlerStartedAt.get(polledContactRequestId)! - pollEnqueuedAt;
    assert.ok(pollLatencyMs >= 0 && pollLatencyMs < 1_000);
    console.info(JSON.stringify({ event: "queue_latency_measurement", mechanism: "polling", milliseconds: Math.round(pollLatencyMs * 100) / 100 }));

    const beforeInvalidSignal = seenContactIds.length;
    await admin.$queryRaw<Array<{ notified: number }>>`
      SELECT 1 AS notified FROM (SELECT pg_notify('golden_website_jobs', 'arbitrary input; DROP TABLE public.jobs; --')) AS signal
    `;
    await new Promise((resolve) => setTimeout(resolve, 100));
    assert.equal(seenContactIds.length, beforeInvalidSignal);
    assert.equal(await admin.job.count(), jobIds.length);
  } finally {
    await scheduler.stop(1_000);
    await listener.close();
  }
});

test("listener reconnects, registers LISTEN again, and scans work created while disconnected", async (testContext) => {
  const prisma = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prisma);
  const seenContactIds: string[] = [];
  const registry = registryFor(async (payload) => {
    seenContactIds.push((payload as { contactRequestId: string }).contactRequestId);
  });
  const workerId = `reconnect-test:${randomUUID().slice(0, 8)}`;
  const workerConfig = config({ pollIntervalMs: 5_000 });
  const health = new WorkerHealth(`/tmp/golden-worker-test-${randomUUID()}.json`);
  const scheduler = new JobScheduler({
    prisma,
    registry,
    config: workerConfig,
    workerId,
    health,
    execute: createJobProcessor({ prisma, registry, config: workerConfig, workerId })
  });
  const listenerUrl = new URL(workerUrl!);
  listenerUrl.searchParams.set("application_name", workerId);
  const connectionStates: boolean[] = [];
  const listener = new JobNotificationListener(
    listenerUrl.toString(),
    () => scheduler.requestSearch(),
    (connected) => {
      connectionStates.push(connected);
      health.setDatabaseConnected(connected);
    },
    workerId
  );

  await listener.start();
  scheduler.start();

  try {
    await waitFor(async () => connectionStates.includes(true));
    const backends = await admin.$queryRaw<Array<{ pid: number }>>`
      SELECT pid FROM pg_stat_activity WHERE application_name = ${workerId}
    `;
    assert.equal(backends.length, 1);
    await admin.$queryRaw`SELECT pg_terminate_backend(${backends[0]!.pid}) AS terminated`;
    await waitFor(async () => connectionStates.includes(false));

    const contactId = await createContact(contactIds);
    const queued = await enqueueJob(web, {
      type: "CONTACT_NOTIFICATION",
      payload: { contactRequestId: contactId },
      idempotencyKey: randomUUID()
    });
    jobIds.push(queued.id);

    await waitFor(async () => connectionStates.filter(Boolean).length >= 2);
    await waitFor(async () => (await admin.job.findUnique({ where: { id: queued.id } }))?.status === "COMPLETED");
    assert.ok(seenContactIds.includes(contactId));
  } finally {
    await scheduler.stop(1_000);
    await listener.close();
  }
});

test("two workers reserve disjoint tasks with capacity bounded by each free slot count", async (testContext) => {
  const workerA = await createWorkerDb();
  const workerB = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, workerA);
  testContext.after(async () => workerB.$disconnect());
  for (let index = 0; index < 3; index += 1) await createTask(contactIds, jobIds);

  const testRegistry = registryFor(async () => undefined);
  const claims = await Promise.all([
    claimJobs(workerA, {
      workerId: "reservation-worker-a",
      capacity: 2,
      leaseDurationMs: 120_000,
      maxAttempts: 5,
      registry: testRegistry
    }),
    claimJobs(workerB, {
      workerId: "reservation-worker-b",
      capacity: 2,
      leaseDurationMs: 120_000,
      maxAttempts: 5,
      registry: testRegistry
    })
  ]);

  const reservations = claims.flatMap((result) => result.jobs);
  assert.equal(reservations.length, 3);
  assert.ok(claims.every((result) => result.jobs.length <= 2));
  assert.equal(new Set(reservations.map((job) => job.id)).size, 3);
  assert.equal(new Set(reservations.map((job) => job.lockToken)).size, 3);
  assert.equal(reservations.filter((job) => job.lockedBy === "reservation-worker-a").length <= 2, true);
});

test("expired leases are recovered, last attempts fail, and old tokens cannot write", async (testContext) => {
  const prismaA = await createWorkerDb();
  const prismaB = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prismaA);
  testContext.after(async () => prismaB.$disconnect());
  const testRegistry = registryFor(async () => undefined);
  const firstTask = await createTask(contactIds, jobIds);

  const first = await claimJobs(prismaA, {
    workerId: "recovery-worker-a",
    capacity: 1,
    leaseDurationMs: 1_000,
    maxAttempts: 5,
    registry: testRegistry
  });
  const oldReservation = first.jobs[0]!;
  await new Promise((resolve) => setTimeout(resolve, 1_150));

  const recovered = await claimJobs(prismaB, {
    workerId: "recovery-worker-b",
    capacity: 1,
    leaseDurationMs: 2_000,
    maxAttempts: 5,
    registry: testRegistry
  });
  const newReservation = recovered.jobs.find((job) => job.id === firstTask.id)!;
  assert.ok(recovered.recovered.some((job) => job.id === firstTask.id && job.status === "PENDING"));
  assert.equal(newReservation.attempts, 2);
  assert.notEqual(newReservation.lockToken, oldReservation.lockToken);
  assert.equal(await renewLease(prismaA, oldReservation, 2_000), false);
  assert.equal(await completeJob(prismaA, oldReservation), false);
  assert.equal(await renewLease(prismaB, newReservation, 2_000), true);
  assert.equal(await completeJob(prismaB, newReservation), true);

  const lastAttemptTask = await createTask(contactIds, jobIds);
  const lastAttempt = await claimJobs(prismaA, {
    workerId: "last-attempt-worker",
    capacity: 1,
    leaseDurationMs: 1_000,
    maxAttempts: 1,
    registry: testRegistry
  });
  assert.equal(lastAttempt.jobs[0]?.id, lastAttemptTask.id);
  await new Promise((resolve) => setTimeout(resolve, 1_150));
  const terminal = await claimJobs(prismaB, {
    workerId: "last-attempt-recovery",
    capacity: 1,
    leaseDurationMs: 1_000,
    maxAttempts: 1,
    registry: testRegistry
  });
  assert.equal(terminal.jobs.length, 0);
  assert.ok(terminal.recovered.some((job) => job.id === lastAttemptTask.id && job.status === "FAILED"));
  const failedTask = await admin.job.findUnique({ where: { id: lastAttemptTask.id } });
  assert.equal(failedTask?.status, "FAILED");
  assert.equal(failedTask?.lastErrorCode, "LEASE_EXPIRED");
});

test("terminal contact lease recovery preserves uncertain sends and releases pre-send reservations", async (testContext) => {
  const workerA = await createWorkerDb();
  const workerB = await createWorkerDb();
  const { contactIds, jobIds, emailDeliveryIds, emailReservationIds } = trackRows(testContext, workerA);
  testContext.after(async () => workerB.$disconnect());
  const testRegistry = registryFor(async () => undefined);
  const tasks = [await createTask(contactIds, jobIds, 1), await createTask(contactIds, jobIds, 1)];
  const firstClaim = await claimJobs(workerA, {
    workerId: "terminal-email-recovery-worker",
    capacity: 2,
    leaseDurationMs: 250,
    maxAttempts: 1,
    registry: testRegistry
  });
  assert.equal(firstClaim.jobs.length, 2);

  const sendStartedFixture = {
    deliveryId: randomUUID(),
    reservationId: randomUUID(),
    attemptId: randomUUID(),
    task: tasks[0]!
  };
  const sendNotStartedFixture = {
    deliveryId: randomUUID(),
    reservationId: randomUUID(),
    attemptId: randomUUID(),
    task: tasks[1]!
  };
  emailDeliveryIds.push(sendStartedFixture.deliveryId, sendNotStartedFixture.deliveryId);
  emailReservationIds.push(sendStartedFixture.reservationId, sendNotStartedFixture.reservationId);

  for (const fixture of [sendStartedFixture, sendNotStartedFixture]) {
    await admin.$executeRaw(Prisma.sql`
      INSERT INTO public.email_quota_reservations (id, provider, recipient_units, status)
      VALUES (
        ${fixture.reservationId}::uuid,
        'BREVO'::public.email_provider,
        1,
        ${fixture === sendStartedFixture ? "STARTED" : "RESERVED"}::public.email_quota_reservation_status
      )
    `);
    await admin.$executeRaw(Prisma.sql`
      INSERT INTO public.email_deliveries
        (id, notification_type, contact_request_id, job_id, idempotency_key,
         status, provider, template_version)
      VALUES (
        ${fixture.deliveryId}::uuid,
        'CONTACT_NOTIFICATION',
        ${fixture.task.contactRequestId}::uuid,
        ${fixture.task.id}::uuid,
        ${`delivery:${fixture.deliveryId}`},
        'PROCESSING'::public.email_delivery_status,
        'BREVO'::public.email_provider,
        'contact-notification-v1'
      )
    `);
    await admin.$executeRaw(Prisma.sql`
      INSERT INTO public.email_delivery_attempts
        (id, delivery_id, provider, attempt_number, idempotency_key, payload_fingerprint,
         status, quota_reservation_id, started_at)
      VALUES (
        ${fixture.attemptId}::uuid,
        ${fixture.deliveryId}::uuid,
        'BREVO'::public.email_provider,
        1,
        ${`delivery:${fixture.deliveryId}:attempt:1`},
        repeat('a', 64),
        ${fixture === sendStartedFixture ? "STARTED" : "RESERVED"}::public.email_attempt_status,
        ${fixture.reservationId}::uuid,
        CASE WHEN ${fixture === sendStartedFixture} THEN clock_timestamp() ELSE NULL END
      )
    `);
  }

  await new Promise((resolve) => setTimeout(resolve, 350));
  const terminal = await claimJobs(workerB, {
    workerId: "terminal-email-recovery-reclaimer",
    capacity: 2,
    leaseDurationMs: 10_000,
    maxAttempts: 1,
    registry: testRegistry
  });
  assert.equal(terminal.jobs.length, 0);
  assert.equal(terminal.recovered.filter((job) => job.status === "FAILED").length, 2);

  const outcomes = await admin.$queryRaw<Array<{
    deliveryStatus: string;
    deliveryError: string | null;
    attemptStatus: string;
    attemptError: string | null;
    reservationStatus: string;
  }>>(Prisma.sql`
    SELECT delivery.status::text AS "deliveryStatus", delivery.last_error_code AS "deliveryError",
      attempt.status::text AS "attemptStatus", attempt.error_code AS "attemptError",
      reservation.status::text AS "reservationStatus"
    FROM public.email_deliveries AS delivery
    JOIN public.email_delivery_attempts AS attempt ON attempt.delivery_id = delivery.id
    JOIN public.email_quota_reservations AS reservation ON reservation.id = attempt.quota_reservation_id
    WHERE delivery.id IN (${Prisma.join([sendStartedFixture.deliveryId, sendNotStartedFixture.deliveryId].map((id) => Prisma.sql`${id}::uuid`))})
    ORDER BY delivery.id
  `);
  assert.equal(outcomes.length, 2);
  const startedOutcome = outcomes.find((outcome) => outcome.deliveryStatus === "INDETERMINATE");
  const unstartedOutcome = outcomes.find((outcome) => outcome.deliveryStatus === "FAILED");
  assert.deepEqual(startedOutcome, {
    deliveryStatus: "INDETERMINATE",
    deliveryError: "JOB_LEASE_EXPIRED",
    attemptStatus: "INDETERMINATE",
    attemptError: "JOB_LEASE_EXPIRED",
    reservationStatus: "INDETERMINATE"
  });
  assert.deepEqual(unstartedOutcome, {
    deliveryStatus: "FAILED",
    deliveryError: "JOB_LEASE_EXPIRED",
    attemptStatus: "REJECTED",
    attemptError: "JOB_LEASE_EXPIRED",
    reservationStatus: "RELEASED"
  });
});

test("retry scheduling respects runAt and permanent or indeterminate results do not retry", async (testContext) => {
  const prisma = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prisma);
  const tasks = [];
  for (let index = 0; index < 3; index += 1) tasks.push(await createTask(contactIds, jobIds));
  const testRegistry = registryFor(async () => undefined);
  const claim = await claimJobs(prisma, {
    workerId: "failure-test-worker",
    capacity: 3,
    leaseDurationMs: 10_000,
    maxAttempts: 5,
    registry: testRegistry
  });
  const reservations = new Map(claim.jobs.map((job) => [job.id, job]));

  const transient = reservations.get(tasks[0]!.id)!;
  assert.equal(await recordJobFailure(prisma, transient, {
    kind: "transient",
    code: "TRANSIENT_FAILURE",
    message: "Falha transitória durante o processamento."
  }, 700, 5), "PENDING");
  assert.ok((await nextEligibleDelayMs(prisma, testRegistry, 5))! > 0);

  const permanent = reservations.get(tasks[1]!.id)!;
  assert.equal(await recordJobFailure(prisma, permanent, {
    kind: "permanent",
    code: "PERMANENT_FAILURE",
    message: "A tarefa foi rejeitada e não será repetida automaticamente."
  }, 700, 5), "FAILED");

  const indeterminate = reservations.get(tasks[2]!.id)!;
  assert.equal(await recordJobFailure(prisma, indeterminate, {
    kind: "indeterminate",
    code: "RESULT_INDETERMINATE",
    message: "O resultado não foi confirmado; reconciliação é necessária."
  }, 700, 5), "FAILED");

  assert.equal((await admin.job.findUnique({ where: { id: tasks[1]!.id } }))?.status, "FAILED");
  assert.equal((await admin.job.findUnique({ where: { id: tasks[2]!.id } }))?.lastErrorCode, "RESULT_INDETERMINATE");
  const beforeRunAt = await claimJobs(prisma, {
    workerId: "before-run-at-worker",
    capacity: 1,
    leaseDurationMs: 10_000,
    maxAttempts: 5,
    registry: testRegistry
  });
  assert.equal(beforeRunAt.jobs.length, 0);

  await new Promise((resolve) => setTimeout(resolve, 750));
  const afterRunAt = await claimJobs(prisma, {
    workerId: "after-run-at-worker",
    capacity: 1,
    leaseDurationMs: 10_000,
    maxAttempts: 5,
    registry: testRegistry
  });
  assert.equal(afterRunAt.jobs[0]?.id, tasks[0]!.id);
  assert.equal(afterRunAt.jobs[0]?.attempts, 2);
  assert.equal(await nextEligibleDelayMs(prisma, testRegistry, 5), null);
});

test("repeated capacity deferrals keep a one-attempt job pending without consuming its retry budget", async (testContext) => {
  const prisma = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prisma);
  const task = await createTask(contactIds, jobIds, 1);
  const registry = registryFor(async () => ({
    kind: "deferred" as const,
    runAt: new Date(Date.now() + 60_000),
    code: "WAITING_EMAIL_QUOTA" as const
  }));
  const workerConfig = config({ maxAttempts: 1 });
  const workerId = "capacity-deferral-worker";
  const process = createJobProcessor({ prisma, registry, config: workerConfig, workerId });

  for (let cycle = 0; cycle < 3; cycle += 1) {
    const claimed = await claimJobs(prisma, {
      workerId: `${workerId}-${cycle}`,
      capacity: 1,
      leaseDurationMs: 10_000,
      maxAttempts: 1,
      registry
    });
    assert.equal(claimed.jobs[0]?.id, task.id);
    assert.equal(claimed.jobs[0]?.attempts, 1);
    await process(claimed.jobs[0]!).promise;

    const stored = await admin.job.findUnique({ where: { id: task.id } });
    assert.equal(stored?.status, "PENDING");
    assert.equal(stored?.attempts, 0);
    assert.equal(stored?.maxAttempts, 1);
    assert.equal(stored?.lockedBy, null);
    assert.ok(stored && stored.runAt.getTime() > Date.now());

    if (cycle < 2) {
      await admin.$executeRaw`
        UPDATE public.jobs SET run_at = clock_timestamp(), updated_at = clock_timestamp()
        WHERE id = ${task.id}::uuid AND status = 'PENDING'::public.job_status
      `;
    }
  }
});

test("long handlers renew leases and handler timeouts become indeterminate failures", async (testContext) => {
  const prisma = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prisma);
  const longTask = await createTask(contactIds, jobIds);
  const longRegistry = registryFor(async (_payload, context) => {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 1_500);
      context.signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new Error("cancelled"));
      }, { once: true });
    });
  }, 5_000);
  const longConfig = config({ leaseDurationMs: 1_200, leaseRenewIntervalMs: 300 });
  const [claimed] = (await claimJobs(prisma, {
    workerId: "renewal-worker",
    capacity: 1,
    leaseDurationMs: longConfig.WORKER_LEASE_DURATION_MS,
    maxAttempts: 5,
    registry: longRegistry
  })).jobs;
  assert.ok(claimed);
  await createJobProcessor({ prisma, registry: longRegistry, config: longConfig, workerId: "renewal-worker" })(claimed).promise;
  assert.equal((await admin.job.findUnique({ where: { id: longTask.id } }))?.status, "COMPLETED");

  const timeoutTask = await createTask(contactIds, jobIds);
  let signalWasAborted = false;
  const timeoutRegistry = registryFor(async (_payload, context) => {
    await new Promise<void>((_resolve, reject) => {
      context.signal.addEventListener("abort", () => {
        signalWasAborted = true;
        reject(new Error("timeout"));
      }, { once: true });
    });
  }, 100);
  const timeoutConfig = config({ leaseDurationMs: 1_200, leaseRenewIntervalMs: 300 });
  const [timeoutClaim] = (await claimJobs(prisma, {
    workerId: "timeout-worker",
    capacity: 1,
    leaseDurationMs: timeoutConfig.WORKER_LEASE_DURATION_MS,
    maxAttempts: 5,
    registry: timeoutRegistry
  })).jobs;
  assert.ok(timeoutClaim);
  await createJobProcessor({ prisma, registry: timeoutRegistry, config: timeoutConfig, workerId: "timeout-worker" })(timeoutClaim).promise;
  assert.equal(signalWasAborted, true);
  const failed = await admin.job.findUnique({ where: { id: timeoutTask.id } });
  assert.equal(failed?.status, "FAILED");
  assert.equal(failed?.lastErrorCode, "HANDLER_TIMEOUT");
});

test("an unresponsive handler keeps its concurrency slot after timeout", async (testContext) => {
  const prisma = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prisma);
  const timedOutTask = await createTask(contactIds, jobIds);
  const waitingTask = await createTask(contactIds, jobIds);
  let handlerStarted: (() => void) | null = null;
  const started = new Promise<void>((resolve) => { handlerStarted = resolve; });
  const releaseHandler: { current?: () => void } = {};
  const registry = registryFor(async (_payload, context) => {
    if (context.jobId !== timedOutTask.id) return;
    handlerStarted?.();
    await new Promise<void>((resolve) => { releaseHandler.current = resolve; });
  }, 100);
  const workerConfig = config({ concurrency: 1, pollIntervalMs: 100, leaseDurationMs: 1_200, leaseRenewIntervalMs: 300 });
  const workerId = `timeout-capacity:${randomUUID().slice(0, 8)}`;
  const scheduler = new JobScheduler({
    prisma,
    registry,
    config: workerConfig,
    workerId,
    health: new WorkerHealth(`/tmp/golden-worker-test-${randomUUID()}.json`),
    execute: createJobProcessor({ prisma, registry, config: workerConfig, workerId })
  });
  scheduler.start();

  try {
    await started;
    await waitFor(async () => (await admin.job.findUnique({ where: { id: timedOutTask.id } }))?.lastErrorCode === "HANDLER_TIMEOUT");
    await new Promise((resolve) => setTimeout(resolve, 150));
    assert.equal((await admin.job.findUnique({ where: { id: timedOutTask.id } }))?.status, "FAILED");
    assert.equal((await admin.job.findUnique({ where: { id: waitingTask.id } }))?.status, "PENDING");

    releaseHandler.current?.();
    await waitFor(async () => (await admin.job.findUnique({ where: { id: waitingTask.id } }))?.status === "COMPLETED");
  } finally {
    releaseHandler.current?.();
    await scheduler.stop(1_000);
  }
});

test("scheduler shutdown stops reservations and leaves an unconfirmed task leased for recovery", async (testContext) => {
  const prisma = await createWorkerDb();
  const { contactIds, jobIds } = trackRows(testContext, prisma);
  const task = await createTask(contactIds, jobIds);
  let startedResolve: (() => void) | null = null;
  const started = new Promise<void>((resolve) => { startedResolve = resolve; });
  const testRegistry = registryFor(async (_payload, context) => {
    startedResolve?.();
    await new Promise<void>((resolve) => {
      context.signal.addEventListener("abort", () => resolve(), { once: true });
    });
  });
  const workerConfig = config({ concurrency: 1, leaseDurationMs: 120_000, leaseRenewIntervalMs: 30_000 });
  const workerId = "shutdown-test-worker";
  const scheduler = new JobScheduler({
    prisma,
    registry: testRegistry,
    config: workerConfig,
    workerId,
    health: new WorkerHealth(`/tmp/golden-worker-test-${randomUUID()}.json`),
    execute: createJobProcessor({ prisma, registry: testRegistry, config: workerConfig, workerId })
  });
  scheduler.start();

  await started;
  await scheduler.stop(100);
  await new Promise((resolve) => setTimeout(resolve, 100));
  const current = await admin.job.findUnique({ where: { id: task.id } });
  assert.equal(current?.status, "PROCESSING");
  assert.equal(current?.attempts, 1);
});

test("worker registry wires the operational notification handler while the base contract stays inert", () => {
  assert.equal(jobRegistry.CONTACT_NOTIFICATION.enabled, false);
  assert.equal(jobRegistry.CONTACT_NOTIFICATION.handler, null);
  const operationalRegistry = createWorkerJobRegistry(admin, { enabled: false });
  assert.equal(operationalRegistry.CONTACT_NOTIFICATION.enabled, true);
  assert.equal(typeof operationalRegistry.CONTACT_NOTIFICATION.handler, "function");
  const unknownFailure = new JobExecutionError("indeterminate", "RESULT_INDETERMINATE");
  assert.equal(jobRegistry.CONTACT_NOTIFICATION.classifyError(unknownFailure).reconciliationRequired, true);
});

test("SIGTERM closes an idle worker without leaving timers or listener connections", async () => {
  const workerEnvironment: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    PATH: process.env.PATH,
    WORKER_DATABASE_URL: workerUrl!,
    WORKER_CONCURRENCY: "1",
    WORKER_POLL_INTERVAL_MS: "200",
    WORKER_LEASE_DURATION_MS: "1200",
    WORKER_LEASE_RENEW_INTERVAL_MS: "200",
    WORKER_SHUTDOWN_TIMEOUT_MS: "1000"
  };
  const child = spawn(process.execPath, ["--import", "tsx", "src/worker/index.ts"], {
    cwd: process.cwd(),
    env: workerEnvironment,
    stdio: ["ignore", "pipe", "pipe"] as const
  });
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk: string) => { output += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk: string) => { output += chunk; });

  try {
    if (!output.includes('"event":"listener_connected"')) {
      await withTimeout(new Promise<void>((resolve, reject) => {
        child.stdout.on("data", () => {
          if (output.includes('"event":"listener_connected"')) resolve();
        });
        child.once("error", reject);
      }), 5_000, "worker did not connect");
    }

    const exit = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) => {
      child.once("exit", (code, signal) => resolve({ code, signal }));
    });
    child.kill("SIGTERM");
    const stopped = await withTimeout(exit, 5_000, "worker did not stop after SIGTERM");

    assert.equal(stopped.code, 0);
    assert.match(output, /"event":"worker_shutdown_complete"/);
  } finally {
    if (child.exitCode === null) child.kill("SIGKILL");
  }
});
