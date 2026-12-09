import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { requireLocalTestDatabaseUrl } from "../config/test-database-env";
import { getPrismaClient } from "./prisma";

function requiredUrl(variable: string) {
  return requireLocalTestDatabaseUrl(variable as "TEST_DATABASE_ADMIN_URL" | "TEST_MIGRATION_DATABASE_URL" | "TEST_WORKER_DATABASE_URL");
}

const admin = new PrismaClient({
  adapter: new PrismaPg({ connectionString: requiredUrl("TEST_DATABASE_ADMIN_URL") })
});
const migrator = new PrismaClient({
  adapter: new PrismaPg({ connectionString: requiredUrl("TEST_MIGRATION_DATABASE_URL") })
});
const worker = new PrismaClient({
  adapter: new PrismaPg({ connectionString: requiredUrl("TEST_WORKER_DATABASE_URL") })
});
requireLocalTestDatabaseUrl("DATABASE_URL");
const web = getPrismaClient();
const probeTable = "__golden_permission_probe";
const probeRole = "__golden_permission_probe_role";
let permissionProbeContactId: string | undefined;
let permissionProbeSubmissionKey: string | undefined;
let permissionProbeRateHash: string | undefined;
let permissionProbeGoogleJobId: string | undefined;
let permissionProbeGoogleSnapshotKey: string | undefined;
let permissionProbeGoogleScheduleKey: string | undefined;

after(async () => {
  if (permissionProbeGoogleJobId) {
    await admin.$executeRaw`DELETE FROM public.jobs WHERE id = ${permissionProbeGoogleJobId}::uuid`;
  }
  if (permissionProbeGoogleSnapshotKey) {
    await admin.$executeRaw`DELETE FROM public.google_reviews_snapshots WHERE establishment_key = ${permissionProbeGoogleSnapshotKey}`;
  }
  if (permissionProbeGoogleScheduleKey) {
    await admin.$executeRaw`DELETE FROM public.google_reviews_schedules WHERE establishment_key = ${permissionProbeGoogleScheduleKey}`;
  }
  if (permissionProbeSubmissionKey) {
    await admin.$executeRaw`DELETE FROM public.contact_request_submissions WHERE idempotency_key = ${permissionProbeSubmissionKey}::uuid`;
  }
  if (permissionProbeContactId) {
    await admin.$executeRaw`DELETE FROM public.contact_requests WHERE id = ${permissionProbeContactId}::uuid`;
  }
  if (permissionProbeRateHash) {
    await admin.$executeRaw`DELETE FROM public.contact_rate_limit_buckets WHERE subject_hash = ${permissionProbeRateHash}`;
  }
  await admin.$executeRawUnsafe(`DROP TABLE IF EXISTS public.${probeTable}`);
  await admin.$executeRawUnsafe(`DROP ROLE IF EXISTS ${probeRole}`);
  await Promise.all([
    admin.$disconnect(),
    migrator.$disconnect(),
    worker.$disconnect(),
    web.$disconnect()
  ]);
});

test("migrator can deploy and own DDL, without database or role administration", async () => {
  const [identity] = await migrator.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
  assert.equal(identity.current_user, "website_migrator");

  await migrator.$executeRawUnsafe(`CREATE TABLE public.${probeTable} (id integer PRIMARY KEY)`);
  await migrator.$executeRawUnsafe(`DROP TABLE public.${probeTable}`);
  await assert.rejects(migrator.$executeRawUnsafe(`CREATE ROLE ${probeRole} NOLOGIN`));

  const [privileges] = await admin.$queryRaw<Array<{
    create_database: boolean;
    create_roles: boolean;
    superuser: boolean;
    bypass_rls: boolean;
  }>>`
    SELECT
      rolcreatedb AS create_database,
      rolcreaterole AS create_roles,
      rolsuper AS superuser,
      rolbypassrls AS bypass_rls
    FROM pg_roles
    WHERE rolname = 'website_migrator'
  `;
  assert.deepEqual(privileges, {
    create_database: false,
    create_roles: false,
    superuser: false,
    bypass_rls: false
  });
});

test("web can create contact outbox rows but cannot process or mutate jobs", async () => {
  const [identity] = await web.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
  assert.equal(identity.current_user, "website_web");

  await web.$queryRaw`SELECT id FROM public.contact_requests LIMIT 1`;
  await assert.rejects(web.$queryRaw`SELECT name FROM public.contact_requests LIMIT 1`);
  await web.$queryRaw`SELECT id, status, payload FROM public.jobs LIMIT 1`;
  await web.$queryRaw`SELECT establishment_key, snapshot, fetched_at, expires_at, format_version FROM public.google_reviews_snapshots LIMIT 1`;
  await assert.rejects(web.$queryRaw`SELECT enabled, next_run_at FROM public.google_reviews_schedules LIMIT 1`);
  await assert.rejects(web.$executeRaw`UPDATE public.google_reviews_snapshots SET fetched_at = fetched_at`);
  await web.$queryRaw`SELECT idempotency_key, fingerprint, status, lease_expires_at FROM public.contact_request_submissions LIMIT 1`;
  await assert.rejects(web.$queryRaw`SELECT contact_request_id FROM public.contact_request_submissions LIMIT 1`);
  await web.$queryRaw`SELECT scope, subject_hash, window_start, hit_count, expires_at FROM public.contact_rate_limit_buckets LIMIT 1`;
  await assert.rejects(web.$queryRaw`SELECT id, status FROM public.email_deliveries LIMIT 1`);
  await assert.rejects(web.$queryRaw`SELECT id, status FROM public.email_delivery_attempts LIMIT 1`);
  await assert.rejects(web.$queryRaw`SELECT provider, circuit_state FROM public.email_provider_state LIMIT 1`);

  const probeContact = await admin.$queryRaw<Array<{ id: string }>>`
    INSERT INTO public.contact_requests (name, whatsapp, subject, source)
    VALUES ('Contato Sintético de Permissão', '+5598981234567', 'Assunto sintético', 'other')
    RETURNING id::text AS id
  `;
  permissionProbeContactId = probeContact[0]!.id;
  permissionProbeSubmissionKey = randomUUID();
  const probeClaim = randomUUID();
  await web.$executeRaw`
    INSERT INTO public.contact_request_submissions
      (idempotency_key, fingerprint, status, claim_token, lease_expires_at)
    VALUES (${permissionProbeSubmissionKey}::uuid, ${"a".repeat(64)}, 'VERIFYING', ${probeClaim}::uuid, clock_timestamp() + INTERVAL '1 minute')
  `;
  await web.$executeRaw`
    UPDATE public.contact_request_submissions
    SET status = 'COMMITTED', claim_token = NULL, lease_expires_at = NULL,
        contact_request_id = ${permissionProbeContactId}::uuid
    WHERE idempotency_key = ${permissionProbeSubmissionKey}::uuid AND claim_token = ${probeClaim}::uuid
  `;
  const deletedCommittedSubmission = await web.$queryRaw<Array<{ idempotencyKey: string }>>`
    DELETE FROM public.contact_request_submissions
    WHERE idempotency_key = ${permissionProbeSubmissionKey}::uuid
    RETURNING idempotency_key::text AS "idempotencyKey"
  `;
  assert.deepEqual(deletedCommittedSubmission, []);

  const expiredSubmissionKey = randomUUID();
  await web.$executeRaw`
    INSERT INTO public.contact_request_submissions
      (idempotency_key, fingerprint, status, claim_token, lease_expires_at, expires_at)
    VALUES (
      ${expiredSubmissionKey}::uuid,
      ${"c".repeat(64)},
      'VERIFYING',
      ${randomUUID()}::uuid,
      clock_timestamp() + INTERVAL '1 minute',
      clock_timestamp() - INTERVAL '1 second'
    )
  `;
  const deletedExpiredSubmission = await web.$queryRaw<Array<{ idempotencyKey: string }>>`
    DELETE FROM public.contact_request_submissions
    WHERE idempotency_key = ${expiredSubmissionKey}::uuid
    RETURNING idempotency_key::text AS "idempotencyKey"
  `;
  assert.deepEqual(deletedExpiredSubmission.map(({ idempotencyKey }) => idempotencyKey), [expiredSubmissionKey]);

  permissionProbeRateHash = "b".repeat(64);
  await web.$executeRaw`
    INSERT INTO public.contact_rate_limit_buckets (scope, subject_hash, window_start, hit_count, expires_at)
    VALUES ('attempt', ${permissionProbeRateHash}, date_bin('10 minutes', clock_timestamp(), TIMESTAMPTZ 'epoch'), 1,
      date_bin('10 minutes', clock_timestamp(), TIMESTAMPTZ 'epoch') + INTERVAL '20 minutes')
    ON CONFLICT DO NOTHING
  `;
  const deletedLiveBucket = await web.$queryRaw<Array<{ subjectHash: string }>>`
    DELETE FROM public.contact_rate_limit_buckets
    WHERE subject_hash = ${permissionProbeRateHash}
    RETURNING subject_hash AS "subjectHash"
  `;
  assert.deepEqual(deletedLiveBucket, []);
  await assert.rejects(web.$executeRawUnsafe(`CREATE TABLE public.${probeTable} (id integer)`));
  await assert.rejects(web.$executeRaw`ALTER TABLE public.contact_requests ADD COLUMN permission_probe integer`);
  await assert.rejects(web.$executeRaw`DROP TABLE public.contact_requests`);
  await assert.rejects(web.$executeRaw`UPDATE public.contact_requests SET status = 'closed'`);
  await assert.rejects(web.$executeRaw`DELETE FROM public.contact_requests`);
  await assert.rejects(web.$executeRaw`UPDATE public.jobs SET status = 'COMPLETED'`);
  await assert.rejects(web.$executeRaw`UPDATE public.jobs SET attempts = 1`);
  await assert.rejects(web.$executeRaw`UPDATE public.jobs SET locked_until = clock_timestamp()`);
  await assert.rejects(web.$executeRaw`DELETE FROM public.jobs`);
  await assert.rejects(web.$executeRaw`
    INSERT INTO public.jobs (job_type, payload, contact_request_id, idempotency_key, max_attempts, run_at, created_at, updated_at)
    VALUES (
      'GOOGLE_REVIEWS_SYNC'::public.job_type,
      ${JSON.stringify({ establishmentKey: "golden-contadores", cycleId: randomUUID() })}::jsonb,
      NULL,
      ${`google-web:${randomUUID()}`},
      5,
      clock_timestamp(),
      clock_timestamp(),
      clock_timestamp()
    )
  `);
  await assert.rejects(web.$queryRaw`SELECT * FROM public._prisma_migrations LIMIT 1`);
  await assert.rejects(web.$executeRawUnsafe(`CREATE ROLE ${probeRole} NOLOGIN`));

  const [capabilities] = await admin.$queryRaw<Array<{
    connect: boolean;
    schema_usage: boolean;
    schema_create: boolean;
    insert_name: boolean;
    select_id: boolean;
    select_name: boolean;
    insert_status: boolean;
    jobs_insert_type: boolean;
    jobs_insert_payload: boolean;
    jobs_update_status: boolean;
    jobs_update_attempts: boolean;
    jobs_select_payload: boolean;
    jobs_table_delete: boolean;
    migration_table_read: boolean;
    submission_table_select: boolean;
    submission_fingerprint_select: boolean;
    submission_expiry_select: boolean;
    submission_contact_id_select: boolean;
    submission_status_update: boolean;
    submission_delete: boolean;
    rate_table_select: boolean;
    rate_hit_count_update: boolean;
    rate_delete: boolean;
    contact_name_select: boolean;
    delivery_status_select: boolean;
    delivery_status_update: boolean;
    attempt_status_insert: boolean;
    attempt_status_update: boolean;
    quota_status_update: boolean;
    provider_state_update: boolean;
  }>>`
    SELECT
      has_database_privilege('website_web', current_database(), 'CONNECT') AS connect,
      has_schema_privilege('website_web', 'public', 'USAGE') AS schema_usage,
      has_schema_privilege('website_web', 'public', 'CREATE') AS schema_create,
      has_column_privilege('website_web', 'public.contact_requests', 'name', 'INSERT') AS insert_name,
      has_column_privilege('website_web', 'public.contact_requests', 'id', 'SELECT') AS select_id,
      has_column_privilege('website_web', 'public.contact_requests', 'name', 'SELECT') AS select_name,
      has_column_privilege('website_web', 'public.contact_requests', 'status', 'INSERT') AS insert_status,
      has_column_privilege('website_web', 'public.jobs', 'job_type', 'INSERT') AS jobs_insert_type,
      has_column_privilege('website_web', 'public.jobs', 'payload', 'INSERT') AS jobs_insert_payload,
      has_column_privilege('website_web', 'public.jobs', 'status', 'UPDATE') AS jobs_update_status,
      has_column_privilege('website_web', 'public.jobs', 'attempts', 'UPDATE') AS jobs_update_attempts,
      has_column_privilege('website_web', 'public.jobs', 'payload', 'SELECT') AS jobs_select_payload,
      has_table_privilege('website_web', 'public.jobs', 'DELETE') AS jobs_table_delete,
      has_table_privilege('website_web', 'public._prisma_migrations', 'SELECT') AS migration_table_read,
      has_table_privilege('website_web', 'public.contact_request_submissions', 'SELECT') AS submission_table_select,
      has_column_privilege('website_web', 'public.contact_request_submissions', 'fingerprint', 'SELECT') AS submission_fingerprint_select,
      has_column_privilege('website_web', 'public.contact_request_submissions', 'expires_at', 'SELECT') AS submission_expiry_select,
      has_column_privilege('website_web', 'public.contact_request_submissions', 'contact_request_id', 'SELECT') AS submission_contact_id_select,
      has_column_privilege('website_web', 'public.contact_request_submissions', 'status', 'UPDATE') AS submission_status_update,
      has_table_privilege('website_web', 'public.contact_request_submissions', 'DELETE') AS submission_delete,
      has_table_privilege('website_web', 'public.contact_rate_limit_buckets', 'SELECT') AS rate_table_select,
      has_column_privilege('website_web', 'public.contact_rate_limit_buckets', 'hit_count', 'UPDATE') AS rate_hit_count_update,
      has_table_privilege('website_web', 'public.contact_rate_limit_buckets', 'DELETE') AS rate_delete,
      has_column_privilege('website_web', 'public.contact_requests', 'name', 'SELECT') AS contact_name_select,
      has_column_privilege('website_web', 'public.email_deliveries', 'status', 'SELECT') AS delivery_status_select,
      has_column_privilege('website_web', 'public.email_deliveries', 'status', 'UPDATE') AS delivery_status_update,
      has_column_privilege('website_web', 'public.email_delivery_attempts', 'status', 'INSERT') AS attempt_status_insert,
      has_column_privilege('website_web', 'public.email_delivery_attempts', 'status', 'UPDATE') AS attempt_status_update,
      has_column_privilege('website_web', 'public.email_quota_reservations', 'status', 'UPDATE') AS quota_status_update,
      has_column_privilege('website_web', 'public.email_provider_state', 'circuit_state', 'UPDATE') AS provider_state_update
  `;
  assert.deepEqual(capabilities, {
    connect: true,
    schema_usage: true,
    schema_create: false,
    insert_name: true,
    select_id: true,
    select_name: false,
    insert_status: false,
    jobs_insert_type: true,
    jobs_insert_payload: true,
    jobs_update_status: false,
    jobs_update_attempts: false,
    jobs_select_payload: true,
    jobs_table_delete: false,
    migration_table_read: false,
    submission_table_select: false,
    submission_fingerprint_select: true,
    submission_expiry_select: true,
    submission_contact_id_select: false,
    submission_status_update: true,
    submission_delete: true,
    rate_table_select: false,
    rate_hit_count_update: true,
    rate_delete: true,
    contact_name_select: false,
    delivery_status_select: false,
    delivery_status_update: false,
    attempt_status_insert: false,
    attempt_status_update: false,
    quota_status_update: false,
    provider_state_update: false
  });
});

test("worker can process jobs but cannot read contacts or administer the database", async () => {
  const [identity] = await worker.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
  assert.equal(identity.current_user, "website_worker");
  await worker.$queryRaw`SELECT id, status, payload, locked_until FROM public.jobs LIMIT 1`;
  await worker.$queryRaw`SELECT establishment_key, snapshot, fetched_at, expires_at, format_version FROM public.google_reviews_snapshots LIMIT 1`;
  await worker.$queryRaw`SELECT establishment_key, enabled, interval_hours, state, next_run_at, current_cycle_id FROM public.google_reviews_schedules LIMIT 1`;
  await worker.$executeRaw`UPDATE public.jobs SET attempts = attempts WHERE false`;
  await worker.$executeRaw`UPDATE public.jobs SET locked_until = locked_until WHERE false`;
  await worker.$queryRaw`SELECT id, name, whatsapp, email, subject, message, source, service, created_at FROM public.contact_requests LIMIT 1`;
  await assert.rejects(worker.$queryRaw`SELECT status FROM public.contact_requests LIMIT 1`);
  await assert.rejects(worker.$queryRaw`SELECT idempotency_key FROM public.contact_request_submissions LIMIT 1`);
  await assert.rejects(worker.$queryRaw`SELECT subject_hash FROM public.contact_rate_limit_buckets LIMIT 1`);
  await worker.$queryRaw`SELECT id, status, provider FROM public.email_deliveries LIMIT 1`;
  await worker.$queryRaw`SELECT id, status, idempotency_key, payload_fingerprint FROM public.email_delivery_attempts LIMIT 1`;
  await worker.$queryRaw`SELECT id, recipient_units, status FROM public.email_quota_reservations LIMIT 1`;
  await worker.$queryRaw`SELECT provider, circuit_state, observed_daily_quota FROM public.email_provider_state LIMIT 1`;
  await worker.$executeRaw`UPDATE public.email_deliveries SET status = status WHERE false`;
  await worker.$executeRaw`UPDATE public.email_delivery_attempts SET status = status WHERE false`;
  await worker.$executeRaw`UPDATE public.email_quota_reservations SET status = status WHERE false`;
  await worker.$executeRaw`UPDATE public.email_provider_state SET circuit_state = circuit_state WHERE false`;
  await assert.rejects(worker.$executeRaw`DELETE FROM public.email_deliveries`);
  await assert.rejects(worker.$executeRaw`UPDATE public.contact_requests SET status = status WHERE false`);
  await assert.rejects(worker.$executeRaw`UPDATE public.jobs SET idempotency_key = idempotency_key WHERE false`);
  await assert.rejects(worker.$executeRaw`DELETE FROM public.jobs`);
  await assert.rejects(worker.$executeRaw`DELETE FROM public.google_reviews_schedules`);

  permissionProbeGoogleSnapshotKey = "permission-probe-snapshot";
  await worker.$executeRaw`
    INSERT INTO public.google_reviews_snapshots (establishment_key, snapshot, fetched_at, expires_at, format_version)
    VALUES (
      ${permissionProbeGoogleSnapshotKey},
      ${JSON.stringify({ rating: null, userRatingsTotal: 0, reviews: [] })}::jsonb,
      clock_timestamp(),
      clock_timestamp() + INTERVAL '1 day',
      1
    )
  `;
  await worker.$executeRaw`
    UPDATE public.google_reviews_snapshots
    SET snapshot = ${JSON.stringify({ rating: null, userRatingsTotal: 0, reviews: [] })}::jsonb
    WHERE establishment_key = ${permissionProbeGoogleSnapshotKey}
  `;
  const publicSnapshot = await web.$queryRaw<Array<{ snapshot: unknown }>>`
    SELECT snapshot FROM public.google_reviews_snapshots WHERE establishment_key = ${permissionProbeGoogleSnapshotKey}
  `;
  assert.equal(publicSnapshot.length, 1);

  permissionProbeGoogleScheduleKey = "permission-probe-schedule";
  await worker.$executeRaw`
    INSERT INTO public.google_reviews_schedules (establishment_key, enabled, interval_hours, state, next_run_at)
    VALUES (${permissionProbeGoogleScheduleKey}, FALSE, 24, 'DISABLED', clock_timestamp())
  `;
  await assert.rejects(web.$queryRaw`SELECT state FROM public.google_reviews_schedules WHERE establishment_key = ${permissionProbeGoogleScheduleKey}`);

  const googleCycleId = randomUUID();
  const googleJob = await worker.$queryRaw<Array<{ id: string }>>`
    INSERT INTO public.jobs (job_type, payload, contact_request_id, idempotency_key, max_attempts, run_at, created_at, updated_at)
    VALUES (
      'GOOGLE_REVIEWS_SYNC'::public.job_type,
      ${JSON.stringify({ establishmentKey: "golden-contadores", cycleId: googleCycleId })}::jsonb,
      NULL,
      ${`google-worker:${googleCycleId}`},
      5,
      clock_timestamp(),
      clock_timestamp(),
      clock_timestamp()
    )
    RETURNING id::text AS id
  `;
  permissionProbeGoogleJobId = googleJob[0]!.id;
  await assert.rejects(worker.$executeRaw`
    INSERT INTO public.jobs (job_type, payload, contact_request_id, idempotency_key, max_attempts, run_at, created_at, updated_at)
    VALUES (
      'CONTACT_NOTIFICATION'::public.job_type,
      ${JSON.stringify({ contactRequestId: randomUUID() })}::jsonb,
      ${randomUUID()}::uuid,
      ${`worker-contact:${randomUUID()}`},
      5,
      clock_timestamp(),
      clock_timestamp(),
      clock_timestamp()
    )
  `);
  await assert.rejects(worker.$queryRaw`SELECT * FROM public._prisma_migrations LIMIT 1`);
  await assert.rejects(worker.$executeRawUnsafe(`CREATE TABLE public.${probeTable} (id integer)`));
  await assert.rejects(worker.$executeRawUnsafe(`CREATE ROLE ${probeRole} NOLOGIN`));

  const [capabilities] = await admin.$queryRaw<Array<{
    connect: boolean;
    schema_usage: boolean;
    schema_create: boolean;
    contact_select: boolean;
    contact_insert: boolean;
    jobs_select: boolean;
    jobs_insert: boolean;
    jobs_delete: boolean;
    jobs_update_attempts: boolean;
    jobs_update_key: boolean;
    migration_select: boolean;
    submissions_select: boolean;
    rate_limits_select: boolean;
    contact_table_select: boolean;
    contact_name_select: boolean;
    contact_status_select: boolean;
    email_delivery_select: boolean;
    email_delivery_update: boolean;
    email_attempt_insert: boolean;
    email_attempt_update: boolean;
    email_attempt_fingerprint_select: boolean;
    email_attempt_fingerprint_insert: boolean;
    email_quota_update: boolean;
    provider_state_update: boolean;
  }>>`
    SELECT
      has_database_privilege('website_worker', current_database(), 'CONNECT') AS connect,
      has_schema_privilege('website_worker', 'public', 'USAGE') AS schema_usage,
      has_schema_privilege('website_worker', 'public', 'CREATE') AS schema_create,
      has_table_privilege('website_worker', 'public.contact_requests', 'SELECT') AS contact_select,
      has_table_privilege('website_worker', 'public.contact_requests', 'INSERT') AS contact_insert,
      has_table_privilege('website_worker', 'public.jobs', 'SELECT') AS jobs_select,
      has_table_privilege('website_worker', 'public.jobs', 'INSERT') AS jobs_insert,
      has_table_privilege('website_worker', 'public.jobs', 'DELETE') AS jobs_delete,
      has_column_privilege('website_worker', 'public.jobs', 'attempts', 'UPDATE') AS jobs_update_attempts,
      has_column_privilege('website_worker', 'public.jobs', 'idempotency_key', 'UPDATE') AS jobs_update_key,
      has_table_privilege('website_worker', 'public._prisma_migrations', 'SELECT') AS migration_select,
      has_table_privilege('website_worker', 'public.contact_request_submissions', 'SELECT') AS submissions_select,
      has_table_privilege('website_worker', 'public.contact_rate_limit_buckets', 'SELECT') AS rate_limits_select,
      has_table_privilege('website_worker', 'public.contact_requests', 'SELECT') AS contact_table_select,
      has_column_privilege('website_worker', 'public.contact_requests', 'name', 'SELECT') AS contact_name_select,
      has_column_privilege('website_worker', 'public.contact_requests', 'status', 'SELECT') AS contact_status_select,
      has_column_privilege('website_worker', 'public.email_deliveries', 'status', 'SELECT') AS email_delivery_select,
      has_column_privilege('website_worker', 'public.email_deliveries', 'status', 'UPDATE') AS email_delivery_update,
      has_column_privilege('website_worker', 'public.email_delivery_attempts', 'status', 'INSERT') AS email_attempt_insert,
      has_column_privilege('website_worker', 'public.email_delivery_attempts', 'status', 'UPDATE') AS email_attempt_update,
      has_column_privilege('website_worker', 'public.email_delivery_attempts', 'payload_fingerprint', 'SELECT') AS email_attempt_fingerprint_select,
      has_column_privilege('website_worker', 'public.email_delivery_attempts', 'payload_fingerprint', 'INSERT') AS email_attempt_fingerprint_insert,
      has_column_privilege('website_worker', 'public.email_quota_reservations', 'status', 'UPDATE') AS email_quota_update,
      has_column_privilege('website_worker', 'public.email_provider_state', 'circuit_state', 'UPDATE') AS provider_state_update
  `;
  assert.deepEqual(capabilities, {
    connect: true,
    schema_usage: true,
    schema_create: false,
    contact_select: false,
    contact_insert: false,
    jobs_select: true,
    jobs_insert: false,
    jobs_delete: false,
    jobs_update_attempts: true,
    jobs_update_key: false,
    migration_select: false,
    submissions_select: false,
    rate_limits_select: false,
    contact_table_select: false,
    contact_name_select: true,
    contact_status_select: false,
    email_delivery_select: true,
    email_delivery_update: true,
    email_attempt_insert: true,
    email_attempt_update: true,
    email_attempt_fingerprint_select: true,
    email_attempt_fingerprint_insert: true,
    email_quota_update: true,
    provider_state_update: true
  });
});
