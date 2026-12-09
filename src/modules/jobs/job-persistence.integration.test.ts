import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { requireLocalTestDatabaseUrl } from "../../config/test-database-env";
import { getPrismaClient } from "../../database/prisma";
import {
  enqueueJob,
  JobIdempotencyConflictError,
  JobPersistenceError
} from "./job-persistence";

const adminUrl = requireLocalTestDatabaseUrl("TEST_DATABASE_ADMIN_URL");
requireLocalTestDatabaseUrl("DATABASE_URL");

const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl }) });
const web = getPrismaClient();
const contactIds: string[] = [];
const jobIds: string[] = [];

after(async () => {
  if (jobIds.length) await admin.job.deleteMany({ where: { id: { in: jobIds } } });
  if (contactIds.length) await admin.contactRequest.deleteMany({ where: { id: { in: contactIds } } });
  await Promise.all([admin.$disconnect(), web.$disconnect()]);
});

async function createSyntheticContact() {
  const rows = await admin.$queryRaw<Array<{ id: string }>>`
    INSERT INTO public.contact_requests (name, whatsapp, subject, source)
    VALUES ('Contato Sintético', '+5598981234567', 'Tarefa de teste', 'other')
    RETURNING id::text AS id
  `;
  const id = rows[0]!.id;
  contactIds.push(id);
  return id;
}

async function makeTerminal(jobId: string, status: "COMPLETED" | "FAILED") {
  const token = randomUUID();
  await admin.$executeRaw`
    UPDATE public.jobs
    SET status = 'PROCESSING'::public.job_status,
        attempts = 1,
        locked_at = clock_timestamp(),
        locked_until = clock_timestamp() + INTERVAL '60 seconds',
        locked_by = 'integration-test',
        lock_token = ${token}::uuid,
        updated_at = clock_timestamp()
    WHERE id = ${jobId}::uuid
  `;

  await admin.$executeRaw`
    UPDATE public.jobs
    SET status = ${status}::public.job_status,
        locked_at = NULL,
        locked_until = NULL,
        locked_by = NULL,
        lock_token = NULL,
        completed_at = CASE WHEN ${status} = 'COMPLETED' THEN clock_timestamp() ELSE NULL END,
        failed_at = CASE WHEN ${status} = 'FAILED' THEN clock_timestamp() ELSE NULL END,
        updated_at = clock_timestamp()
    WHERE id = ${jobId}::uuid
  `;
}

test("same key and logical payload deduplicate without reopening terminal jobs", async () => {
  const contactId = await createSyntheticContact();
  const otherContactId = await createSyntheticContact();
  const idempotencyKey = randomUUID();
  const input = {
    type: "CONTACT_NOTIFICATION" as const,
    payload: { contactRequestId: contactId },
    idempotencyKey
  };

  const created = await enqueueJob(web, input);
  jobIds.push(created.id);
  assert.equal(created.created, true);
  assert.equal(created.status, "PENDING");

  const duplicate = await enqueueJob(web, input);
  assert.deepEqual(duplicate, { id: created.id, status: "PENDING", created: false });

  await assert.rejects(enqueueJob(web, {
    ...input,
    payload: { contactRequestId: otherContactId }
  }), JobIdempotencyConflictError);

  await makeTerminal(created.id, "COMPLETED");
  const completedDuplicate = await enqueueJob(web, input);
  assert.equal(completedDuplicate.id, created.id);
  assert.equal(completedDuplicate.status, "COMPLETED");
  assert.equal(completedDuplicate.created, false);
  assert.equal(await admin.job.count({ where: { idempotencyKey } }), 1);
});

test("concurrent identical creators produce one durable row and incompatible reuse conflicts", async () => {
  const contactId = await createSyntheticContact();
  const key = randomUUID();
  const input = { type: "CONTACT_NOTIFICATION" as const, payload: { contactRequestId: contactId }, idempotencyKey: key };

  const identical = await Promise.all(Array.from({ length: 8 }, () => enqueueJob(web, input)));
  const created = identical.filter((result) => result.created);
  assert.equal(created.length, 1);
  assert.equal(new Set(identical.map((result) => result.id)).size, 1);
  jobIds.push(created[0]!.id);

  const contactA = await createSyntheticContact();
  const contactB = await createSyntheticContact();
  const conflictingKey = randomUUID();
  const conflicting = await Promise.allSettled([
    enqueueJob(web, {
      type: "CONTACT_NOTIFICATION",
      payload: { contactRequestId: contactA },
      idempotencyKey: conflictingKey
    }),
    enqueueJob(web, {
      type: "CONTACT_NOTIFICATION",
      payload: { contactRequestId: contactB },
      idempotencyKey: conflictingKey
    })
  ]);
  const successes = conflicting.filter((result) => result.status === "fulfilled");
  const failures = conflicting.filter((result) => result.status === "rejected");
  assert.equal(successes.length, 1);
  assert.equal(failures.length, 1);
  assert.ok(failures[0]?.status === "rejected" && failures[0].reason instanceof JobIdempotencyConflictError);
  if (successes[0]?.status === "fulfilled") jobIds.push(successes[0].value.id);
  assert.equal(await admin.job.count({ where: { idempotencyKey: conflictingKey } }), 1);
});

test("invalid task payloads are rejected before a row is written", async () => {
  const idempotencyKey = randomUUID();
  await assert.rejects(enqueueJob(web, {
    type: "CONTACT_NOTIFICATION",
    payload: { email: "person@example.test" },
    idempotencyKey
  }), JobPersistenceError);
  assert.equal(await admin.job.count({ where: { idempotencyKey } }), 0);
});

test("failed jobs preserve their key and remain failed after duplicate creation", async () => {
  const contactId = await createSyntheticContact();
  const idempotencyKey = randomUUID();
  const input = {
    type: "CONTACT_NOTIFICATION" as const,
    payload: { contactRequestId: contactId },
    idempotencyKey
  };
  const created = await enqueueJob(web, input);
  jobIds.push(created.id);
  await makeTerminal(created.id, "FAILED");

  const duplicate = await enqueueJob(web, input);
  assert.equal(duplicate.id, created.id);
  assert.equal(duplicate.status, "FAILED");
  assert.equal(duplicate.created, false);
});
