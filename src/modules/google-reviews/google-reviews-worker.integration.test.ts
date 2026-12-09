import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../../generated/prisma/client";
import { requireLocalTestDatabaseUrl } from "../../config/test-database-env";
import { createPrismaClient } from "../../database/prisma-client";
import { readGoogleReviewsEnvironment } from "../../config/google-reviews-env";
import { jobRegistry, type GoogleReviewsSyncPayload, type JobHandler, type JobHandlerResult, type JobRegistry } from "../jobs/job-contract";
import { createGoogleReviewsScheduleMonitor, createGoogleReviewsSyncHandler, GOOGLE_REVIEWS_ESTABLISHMENT_KEY } from "./google-reviews-worker";
import { claimJobs, completeJob, deferJob, type ClaimedJob, releaseUnstartedJob } from "../../worker/queue-store";
import { GET as getReviews } from "../../../app/api/reviews/route";

const adminUrl = requireLocalTestDatabaseUrl("TEST_DATABASE_ADMIN_URL");
const workerUrl = requireLocalTestDatabaseUrl("TEST_WORKER_DATABASE_URL");

const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl, max: 2 }) });
const worker = createPrismaClient(workerUrl);
const config = readGoogleReviewsEnvironment({
  GOOGLE_REVIEWS_SYNC_ENABLED: "true",
  GOOGLE_BUSINESS_LOCATION_NAME: "accounts/synthetic-account/locations/synthetic-location",
  GOOGLE_BUSINESS_CLIENT_ID: "synthetic-client-id",
  GOOGLE_BUSINESS_CLIENT_SECRET: "synthetic-client-secret",
  GOOGLE_BUSINESS_REFRESH_TOKEN: "synthetic-refresh-token"
});
if (!config.enabled) throw new Error("Test configuration must enable Google sync with synthetic credentials.");

const testRegistry: JobRegistry = {
  CONTACT_NOTIFICATION: { ...jobRegistry.CONTACT_NOTIFICATION, enabled: false, handler: null },
  GOOGLE_REVIEWS_SYNC: { ...jobRegistry.GOOGLE_REVIEWS_SYNC, enabled: true, handler: async () => undefined }
};

const initialSnapshot = {
  rating: 4.6,
  userRatingsTotal: 18,
  reviews: [{
    authorName: "Synthetic Author",
    rating: 5,
    relativePublishTimeDescription: "há 2 dias",
    text: "Synthetic existing content"
  }]
};

function fakeFetcher(reviewResponse: (url: string) => Response) {
  const calls: string[] = [];
  const fetcher = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({ access_token: "synthetic-access-token" });
    }
    return reviewResponse(url);
  }) as typeof fetch;
  return { calls, fetcher };
}

function successFetcher() {
  return fakeFetcher(() => Response.json({
    averageRating: 4.9,
    totalReviewCount: 25,
    reviews: [{
      comment: "  Synthetic replacement text  ",
      createTime: "2026-12-05T12:00:00Z",
      reviewer: { displayName: " Synthetic Reviewer " },
      starRating: "FIVE"
    }]
  }));
}

function registryWith(handler: NonNullable<ReturnType<typeof createGoogleReviewsSyncHandler>>): JobRegistry {
  return {
    CONTACT_NOTIFICATION: { ...jobRegistry.CONTACT_NOTIFICATION, enabled: false, handler: null },
    GOOGLE_REVIEWS_SYNC: {
      ...jobRegistry.GOOGLE_REVIEWS_SYNC,
      enabled: true,
      handler: async (payload, context) => handler(payload as GoogleReviewsSyncPayload, context)
    }
  };
}

async function resetState() {
  await admin.$executeRaw`
    DELETE FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  await admin.$executeRaw`DELETE FROM public.google_reviews_snapshots WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}`;
  await admin.$executeRaw`DELETE FROM public.google_reviews_schedules WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}`;
}

async function seedSnapshot(fetchedAt: Date) {
  await admin.googleReviewsSnapshot.create({
    data: {
      establishmentKey: GOOGLE_REVIEWS_ESTABLISHMENT_KEY,
      snapshot: initialSnapshot,
      fetchedAt,
      expiresAt: new Date(Math.min(
        Date.now() + 20 * 24 * 60 * 60 * 1_000,
        fetchedAt.getTime() + 29 * 24 * 60 * 60 * 1_000
      )),
      formatVersion: 1
    }
  });
}

async function claimOne(registry = testRegistry, workerId = `google-test:${randomUUID()}`) {
  const claimed = await claimJobs(worker, {
    workerId,
    capacity: 1,
    leaseDurationMs: 120_000,
    maxAttempts: 5,
    registry
  });
  return claimed.jobs[0] ?? null;
}

function contextFor(job: ClaimedJob, lockToken = job.lockToken) {
  return {
    jobId: job.id,
    attempt: job.attempts,
    workerId: job.lockedBy,
    lockedBy: job.lockedBy,
    lockToken,
    signal: new AbortController().signal
  };
}

after(async () => {
  await resetState();
  await Promise.all([admin.$disconnect(), worker.$disconnect()]);
});

test("multiple worker monitors persist one due job and collapse several missed days", async () => {
  await resetState();
  const monitor = createGoogleReviewsScheduleMonitor({ prisma: worker, config });
  await Promise.all([monitor(), monitor(), monitor()]);
  const firstJobs = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(Number(firstJobs[0]?.count), 1);

  await admin.$executeRaw`
    DELETE FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  await admin.$executeRaw`
    UPDATE public.google_reviews_schedules
    SET current_cycle_id = NULL,
        active_job_lock_token = NULL,
        state = 'IDLE',
        next_run_at = clock_timestamp() - INTERVAL '3 days'
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  await Promise.all([monitor(), monitor()]);
  await monitor();

  const [schedule] = await admin.$queryRaw<Array<{ nextRunAt: Date; currentCycleId: string | null }>>`
    SELECT next_run_at AS "nextRunAt", current_cycle_id::text AS "currentCycleId"
    FROM public.google_reviews_schedules WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  const pendingJobs = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
      AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
  `;
  assert.ok(schedule?.currentCycleId);
  assert.ok(schedule!.nextRunAt.getTime() < Date.now() - 2 * 24 * 60 * 60 * 1_000);
  assert.equal(Number(pendingJobs[0]?.count), 1);
});

test("a completed Google job without a published snapshot is recovered into cooldown", async () => {
  await resetState();
  const monitor = createGoogleReviewsScheduleMonitor({ prisma: worker, config });
  await monitor();

  const job = await claimOne();
  assert.ok(job);
  assert.equal(await completeJob(worker, job!), true);

  const [stalled] = await admin.$queryRaw<Array<{ currentCycleId: string | null }>>`
    SELECT current_cycle_id::text AS "currentCycleId"
    FROM public.google_reviews_schedules
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.ok(stalled?.currentCycleId);

  await monitor();
  const [recovered] = await admin.$queryRaw<Array<{
    state: string;
    currentCycleId: string | null;
    attemptsInCycle: number;
    consecutiveFailures: number;
    lastErrorCode: string | null;
    nextRunAt: Date;
  }>>`
    SELECT state, current_cycle_id::text AS "currentCycleId",
           attempts_in_cycle AS "attemptsInCycle",
           consecutive_failures AS "consecutiveFailures",
           last_error_code AS "lastErrorCode", next_run_at AS "nextRunAt"
    FROM public.google_reviews_schedules
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(recovered?.state, "COOLDOWN");
  assert.equal(recovered?.currentCycleId, null);
  assert.equal(recovered?.attemptsInCycle, 0);
  assert.equal(recovered?.consecutiveFailures, 1);
  assert.equal(recovered?.lastErrorCode, "GOOGLE_JOB_FAILED");
  assert.ok(recovered!.nextRunAt.getTime() > Date.now() + 23 * 60 * 60 * 1_000);

  await monitor();
  const [activeJobs] = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(Number(activeJobs?.count), 0);
});

test("a fresh snapshot avoids an immediate call after schedule recreation; frequency changes and disablement persist", async () => {
  await resetState();
  await seedSnapshot(new Date(Date.now() - 2 * 60 * 60 * 1_000));
  const monitor = createGoogleReviewsScheduleMonitor({ prisma: worker, config });
  await monitor();
  await monitor();

  const [beforeChange] = await admin.$queryRaw<Array<{ nextRunAt: Date }>>`
    SELECT next_run_at AS "nextRunAt" FROM public.google_reviews_schedules
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.ok(beforeChange!.nextRunAt.getTime() > Date.now() + 21 * 60 * 60 * 1_000);
  const jobs = await admin.$queryRaw<Array<{ count: bigint }>>`SELECT count(*) AS count FROM public.jobs WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type`;
  assert.equal(Number(jobs[0]?.count), 0);

  await createGoogleReviewsScheduleMonitor({ prisma: worker, config: { ...config, intervalHours: 12 } })();
  const [changed] = await admin.$queryRaw<Array<{ intervalHours: number; nextRunAt: Date }>>`
    SELECT interval_hours AS "intervalHours", next_run_at AS "nextRunAt"
    FROM public.google_reviews_schedules WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(changed?.intervalHours, 12);
  assert.equal(changed?.nextRunAt.toISOString(), beforeChange?.nextRunAt.toISOString());

  await createGoogleReviewsScheduleMonitor({ prisma: worker, config: { enabled: false, intervalHours: 12 } })();
  const [disabled] = await admin.$queryRaw<Array<{ enabled: boolean; state: string }>>`
    SELECT enabled, state FROM public.google_reviews_schedules
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.deepEqual(disabled, { enabled: false, state: "DISABLED" });
});

test("same job is claimed once across worker instances and stale fencing tokens cannot call Google", async () => {
  await resetState();
  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const workerB = createPrismaClient(workerUrl!);
  try {
    const [claimedA, claimedB] = await Promise.all([
      claimJobs(worker, { workerId: "google-test-a", capacity: 1, leaseDurationMs: 120_000, maxAttempts: 5, registry: testRegistry }),
      claimJobs(workerB, { workerId: "google-test-b", capacity: 1, leaseDurationMs: 120_000, maxAttempts: 5, registry: testRegistry })
    ]);
    assert.equal(claimedA.jobs.length + claimedB.jobs.length, 1);
    const job = claimedA.jobs[0] ?? claimedB.jobs[0]!;
    const mock = successFetcher();
    const handler = createGoogleReviewsSyncHandler({ prisma: worker, config, fetcher: mock.fetcher });
    assert.ok(handler);
    const staleToken = randomUUID();
    await handler!(job.payload as GoogleReviewsSyncPayload, contextFor(job, staleToken));
    assert.equal(mock.calls.length, 0);
    const [schedule] = await admin.$queryRaw<Array<{ currentCycleId: string | null }>>`
      SELECT current_cycle_id::text AS "currentCycleId" FROM public.google_reviews_schedules
      WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
    `;
    assert.ok(schedule?.currentCycleId);
    await releaseUnstartedJob(worker, job);
  } finally {
    await workerB.$disconnect();
  }
});

test("Google sync takes priority ahead of a contact backlog while the worker still claims three jobs", async () => {
  await resetState();
  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const contactIds: string[] = [];
  let claimedJobs: ClaimedJob[] = [];
  const registry: JobRegistry = {
    CONTACT_NOTIFICATION: {
      ...jobRegistry.CONTACT_NOTIFICATION,
      enabled: true,
      handler: async () => undefined
    },
    GOOGLE_REVIEWS_SYNC: {
      ...jobRegistry.GOOGLE_REVIEWS_SYNC,
      enabled: true,
      handler: async () => undefined
    }
  };

  try {
    for (let index = 0; index < 4; index += 1) {
      const contactId = randomUUID();
      contactIds.push(contactId);
      await admin.$executeRaw`
        INSERT INTO public.contact_requests (id, name, whatsapp, subject, source)
        VALUES (${contactId}::uuid, ${`Synthetic backlog ${index}`}, '+5598981234567', 'Synthetic test', 'other')
      `;
      await admin.$executeRaw`
        INSERT INTO public.jobs (job_type, payload, contact_request_id, idempotency_key, max_attempts, run_at)
        VALUES (
          'CONTACT_NOTIFICATION'::public.job_type,
          ${JSON.stringify({ contactRequestId: contactId })}::jsonb,
          ${contactId}::uuid,
          ${`stage07-contact-backlog:${contactId}`},
          5,
          clock_timestamp()
        )
      `;
    }

    const result = await claimJobs(worker, {
      workerId: "google-backlog-test",
      capacity: 3,
      leaseDurationMs: 120_000,
      maxAttempts: 5,
      registry
    });
    claimedJobs = result.jobs;
    assert.equal(claimedJobs.length, 3);
    assert.deepEqual(claimedJobs.map(({ jobType }) => jobType), [
      "GOOGLE_REVIEWS_SYNC",
      "CONTACT_NOTIFICATION",
      "CONTACT_NOTIFICATION"
    ]);
  } finally {
    await Promise.all(claimedJobs.map((job) => releaseUnstartedJob(worker, job)));
    for (const contactId of contactIds) {
      await admin.$executeRaw`DELETE FROM public.jobs WHERE contact_request_id = ${contactId}::uuid`;
      await admin.$executeRaw`DELETE FROM public.contact_requests WHERE id = ${contactId}::uuid`;
    }
  }
});

test("a valid sync atomically replaces one snapshot and restart does not call Google before nextRunAt", async () => {
  await resetState();
  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const job = await claimOne();
  assert.ok(job);
  const mock = successFetcher();
  const handler = createGoogleReviewsSyncHandler({ prisma: worker, config, fetcher: mock.fetcher });
  assert.ok(handler);
  const result = await handler!(job!.payload as GoogleReviewsSyncPayload, contextFor(job!));
  assert.equal(result, undefined);
  assert.equal(mock.calls.length, 2);
  assert.equal(await completeJob(worker, job!), true);

  const [stored] = await admin.$queryRaw<Array<{ fetchedAt: Date; expiresAt: Date; snapshot: { reviews: Array<{ text: string }> } }>>`
    SELECT fetched_at AS "fetchedAt", expires_at AS "expiresAt", snapshot
    FROM public.google_reviews_snapshots WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(stored?.snapshot.reviews[0]?.text, "  Synthetic replacement text  ");
  assert.ok(stored!.expiresAt.getTime() - stored!.fetchedAt.getTime() <= 29 * 24 * 60 * 60 * 1_000);
  const [schedule] = await admin.$queryRaw<Array<{ nextRunAt: Date; lastSuccessAt: Date | null; currentCycleId: string | null }>>`
    SELECT next_run_at AS "nextRunAt", last_success_at AS "lastSuccessAt", current_cycle_id::text AS "currentCycleId"
    FROM public.google_reviews_schedules WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.ok(schedule?.lastSuccessAt);
  assert.equal(schedule?.currentCycleId, null);
  assert.ok(schedule!.nextRunAt.getTime() > Date.now() + 23 * 60 * 60 * 1_000);

  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const allJobs = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
  `;
  assert.equal(Number(allJobs[0]?.count), 1);
  assert.equal(mock.calls.length, 2);
});

test("five transient attempts preserve the previous snapshot and enter a persistent cooldown", async () => {
  await resetState();
  await seedSnapshot(new Date(Date.now() - 30 * 60 * 60 * 1_000));
  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const mock = fakeFetcher(() => new Response(null, { status: 503 }));
  const handler = createGoogleReviewsSyncHandler({ prisma: worker, config, fetcher: mock.fetcher, random: () => 0 });
  assert.ok(handler);
  const registry = registryWith(handler!);

  for (let cycleAttempt = 1; cycleAttempt <= 5; cycleAttempt += 1) {
    const job = await claimOne(registry);
    assert.ok(job);
    const result: void | JobHandlerResult = await handler!(job!.payload as GoogleReviewsSyncPayload, contextFor(job!));
    if (cycleAttempt < 5) {
      assert.equal(result?.kind, "deferred");
      if (result?.kind === "deferred") {
        assert.equal(await deferJob(worker, job!, result.runAt, "GOOGLE_RETRY"), true);
      }
      await admin.$executeRaw`
        UPDATE public.google_reviews_schedules
        SET next_attempt_at = clock_timestamp() - INTERVAL '1 second',
            next_run_at = clock_timestamp() - INTERVAL '1 second'
        WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
      `;
      await admin.$executeRaw`
        UPDATE public.jobs SET run_at = clock_timestamp() - INTERVAL '1 second'
        WHERE id = ${job!.id}::uuid
      `;
    } else {
      assert.equal(result, undefined);
      assert.equal(await completeJob(worker, job!), true);
    }
  }

  assert.equal(mock.calls.length, 10);
  const [schedule] = await admin.$queryRaw<Array<{ state: string; attemptsInCycle: number; consecutiveFailures: number; lastErrorCode: string; nextRunAt: Date }>>`
    SELECT state, attempts_in_cycle AS "attemptsInCycle", consecutive_failures AS "consecutiveFailures",
           last_error_code AS "lastErrorCode", next_run_at AS "nextRunAt"
    FROM public.google_reviews_schedules WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(schedule?.state, "COOLDOWN");
  assert.equal(schedule?.attemptsInCycle, 0);
  assert.equal(schedule?.consecutiveFailures, 1);
  assert.equal(schedule?.lastErrorCode, "GOOGLE_UPSTREAM_5XX");
  assert.ok(schedule!.nextRunAt.getTime() > Date.now() + 23 * 60 * 60 * 1_000);
  const [snapshot] = await admin.$queryRaw<Array<{ snapshot: Prisma.JsonValue }>>`
    SELECT snapshot FROM public.google_reviews_snapshots WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.deepEqual(snapshot?.snapshot, initialSnapshot);

  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const activeJobs = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
  `;
  assert.equal(Number(activeJobs[0]?.count), 0);
});

test("an invalid GBP response cannot replace the previous snapshot", async () => {
  await resetState();
  await seedSnapshot(new Date(Date.now() - 30 * 60 * 60 * 1_000));
  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const invalid = fakeFetcher(() => Response.json({ totalReviewCount: 7, reviews: [] }));
  const handler = createGoogleReviewsSyncHandler({ prisma: worker, config, fetcher: invalid.fetcher });
  assert.ok(handler);
  const job = await claimOne(registryWith(handler!));
  assert.ok(job);
  const result = await handler!(job!.payload as GoogleReviewsSyncPayload, contextFor(job!));
  assert.equal(result, undefined);
  assert.equal(invalid.calls.length, 2);
  assert.equal(await completeJob(worker, job!), true);

  const [snapshot] = await admin.$queryRaw<Array<{ snapshot: Prisma.JsonValue }>>`
    SELECT snapshot FROM public.google_reviews_snapshots WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.deepEqual(snapshot?.snapshot, initialSnapshot);
  const [schedule] = await admin.$queryRaw<Array<{ state: string; lastErrorCode: string }>>`
    SELECT state, last_error_code AS "lastErrorCode"
    FROM public.google_reviews_schedules WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(schedule?.state, "COOLDOWN");
  assert.equal(schedule?.lastErrorCode, "GOOGLE_INCOMPLETE_RESPONSE");
});

test("expired cache content is removed while one refresh job is persisted", async () => {
  await resetState();
  const fetchedAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1_000);
  await seedSnapshot(fetchedAt);
  await admin.$executeRaw`
    UPDATE public.google_reviews_snapshots
    SET fetched_at = ${fetchedAt},
        expires_at = ${new Date(fetchedAt.getTime() + 29 * 24 * 60 * 60 * 1_000)}
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;

  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const [snapshotRows] = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.google_reviews_snapshots
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  const [activeJobs] = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
  `;
  assert.equal(Number(snapshotRows?.count), 0);
  assert.equal(Number(activeJobs?.count), 1);
});

test("a lost UNLOGGED snapshot is restored by one simulated sync before a future schedule", async () => {
  await resetState();
  await seedSnapshot(new Date(Date.now() - 2 * 60 * 60 * 1_000));
  const monitor = createGoogleReviewsScheduleMonitor({ prisma: worker, config });
  await monitor();
  await admin.$executeRaw`
    UPDATE public.google_reviews_schedules
    SET state = 'IDLE', current_cycle_id = NULL, active_job_lock_token = NULL,
        next_run_at = clock_timestamp() + INTERVAL '10 hours'
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  await admin.$executeRaw`DELETE FROM public.google_reviews_snapshots WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}`;

  const restartedMonitor = createGoogleReviewsScheduleMonitor({ prisma: worker, config });
  assert.equal(await (await getReviews()).json(), null);
  await restartedMonitor();
  await restartedMonitor();
  const [afterLoss] = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(Number(afterLoss?.count), 1);

  const simulatedProvider = successFetcher();
  const handler = createGoogleReviewsSyncHandler({ prisma: worker, config, fetcher: simulatedProvider.fetcher });
  assert.ok(handler);
  const job = await claimOne(registryWith(handler));
  assert.ok(job);
  await handler(job.payload as GoogleReviewsSyncPayload, contextFor(job));
  assert.deepEqual(simulatedProvider.calls, [
    "https://oauth2.googleapis.com/token",
    "https://mybusiness.googleapis.com/v4/accounts/synthetic-account/locations/synthetic-location/reviews?pageSize=24&orderBy=updateTime+desc"
  ]);
  assert.equal(await completeJob(worker, job), true);

  const response = await getReviews();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store, max-age=0");
  const published = await response.json() as {
    rating: number;
    userRatingsTotal: number;
    reviews: Array<{ id: string; authorName: string; rating: number; relativePublishTimeDescription: string; text: string }>;
  };
  assert.equal(published.rating, 4.9);
  assert.equal(published.userRatingsTotal, 25);
  assert.deepEqual(published.reviews, [{
    id: "google-review-0",
    authorName: " Synthetic Reviewer ",
    rating: 5,
    relativePublishTimeDescription: "há 3 dias",
    text: "  Synthetic replacement text  "
  }]);
  const [recoveredSchedule] = await admin.$queryRaw<Array<{ state: string; nextRunAt: Date; currentCycleId: string | null }>>`
    SELECT state, next_run_at AS "nextRunAt", current_cycle_id::text AS "currentCycleId"
    FROM public.google_reviews_schedules
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(recoveredSchedule?.state, "IDLE");
  assert.equal(recoveredSchedule?.currentCycleId, null);
  assert.ok(recoveredSchedule!.nextRunAt.getTime() > Date.now() + 23 * 60 * 60 * 1_000);

  await admin.$executeRaw`
    DELETE FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  await admin.$executeRaw`
    UPDATE public.google_reviews_schedules
    SET state = 'COOLDOWN', current_cycle_id = NULL, active_job_lock_token = NULL,
        next_run_at = clock_timestamp() + INTERVAL '6 hours'
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  await restartedMonitor();
  const [duringCooldown] = await admin.$queryRaw<Array<{ count: bigint }>>`
    SELECT count(*) AS count FROM public.jobs
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
      AND payload->>'establishmentKey' = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(Number(duringCooldown?.count), 0);
});

test("the database rejects a Google snapshot expiry beyond its 29-day maximum", async () => {
  await resetState();
  const fetchedAt = new Date();
  await seedSnapshot(fetchedAt);

  await assert.rejects(
    admin.googleReviewsSnapshot.update({
      where: { establishmentKey: GOOGLE_REVIEWS_ESTABLISHMENT_KEY },
      data: { expiresAt: new Date(fetchedAt.getTime() + 30 * 24 * 60 * 60 * 1_000) }
    }),
    /google_reviews_snapshots_maximum_ttl/
  );
});

test("Retry-After delays a rate-limited cycle; invalid_grant does not retry", async () => {
  await resetState();
  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();
  const limited = fakeFetcher(() => new Response(null, { status: 429, headers: { "Retry-After": "120" } }));
  const handler = createGoogleReviewsSyncHandler({ prisma: worker, config, fetcher: limited.fetcher });
  assert.ok(handler);
  let job = await claimOne(registryWith(handler!));
  assert.ok(job);
  const result = await handler!(job!.payload as GoogleReviewsSyncPayload, contextFor(job!));
  assert.equal(result?.kind, "deferred");
  if (result?.kind === "deferred") {
    assert.ok(result.runAt.getTime() > Date.now() + 100_000);
    assert.equal(await deferJob(worker, job!, result.runAt, "GOOGLE_RETRY"), true);
  }
  const [rateLimited] = await admin.$queryRaw<Array<{ state: string; nextRunAt: Date }>>`
    SELECT state, next_run_at AS "nextRunAt" FROM public.google_reviews_schedules
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(rateLimited?.state, "RETRY_WAIT");
  assert.ok(rateLimited!.nextRunAt.getTime() > Date.now() + 100_000);
  await admin.$executeRaw`DELETE FROM public.jobs WHERE id = ${job!.id}::uuid`;
  await admin.$executeRaw`
    UPDATE public.google_reviews_schedules
    SET current_cycle_id = NULL, active_job_lock_token = NULL, attempts_in_cycle = 0,
        next_attempt_at = NULL, state = 'IDLE', next_run_at = clock_timestamp()
    WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  await createGoogleReviewsScheduleMonitor({ prisma: worker, config })();

  const invalidGrantFetcher = (async () => Response.json({ error: "invalid_grant" }, { status: 400 })) as typeof fetch;
  const invalidHandler = createGoogleReviewsSyncHandler({ prisma: worker, config, fetcher: invalidGrantFetcher });
  assert.ok(invalidHandler);
  job = await claimOne(registryWith(invalidHandler!));
  assert.ok(job);
  const invalidResult = await invalidHandler!(job!.payload as GoogleReviewsSyncPayload, contextFor(job!));
  assert.equal(invalidResult, undefined);
  assert.equal(await completeJob(worker, job!), true);
  const [invalid] = await admin.$queryRaw<Array<{ state: string; attemptsInCycle: number; lastErrorCode: string; currentCycleId: string | null }>>`
    SELECT state, attempts_in_cycle AS "attemptsInCycle", last_error_code AS "lastErrorCode",
           current_cycle_id::text AS "currentCycleId"
    FROM public.google_reviews_schedules WHERE establishment_key = ${GOOGLE_REVIEWS_ESTABLISHMENT_KEY}
  `;
  assert.equal(invalid?.state, "COOLDOWN");
  assert.equal(invalid?.attemptsInCycle, 0);
  assert.equal(invalid?.lastErrorCode, "GOOGLE_INVALID_GRANT");
  assert.equal(invalid?.currentCycleId, null);
});
