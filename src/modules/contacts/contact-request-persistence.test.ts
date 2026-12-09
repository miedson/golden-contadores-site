import "dotenv/config";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { Client } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { requireLocalTestDatabaseUrl } from "../../config/test-database-env";
import { getPrismaClient } from "../../database/prisma";
import {
  beginContactSubmission,
  createContactRequest,
  releaseContactSubmissionClaim,
  ContactRequestIdempotencyConflictError,
  ContactRequestPersistenceError
} from "./contact-request";
import { fingerprintContactRequest } from "./contact-fingerprint";
import { contactRequestInputSchema } from "./contact-request-schema";

const adminUrl = requireLocalTestDatabaseUrl("TEST_DATABASE_ADMIN_URL");
requireLocalTestDatabaseUrl("DATABASE_URL");

const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl }) });
const createdIds: string[] = [];
const createdJobIds: string[] = [];
const syntheticFingerprintSecret = "synthetic-contact-fingerprint-secret-for-tests";

function syntheticSubjectHash(key: string) {
  return createHash("sha256").update("synthetic-contact-subject\0").update(key).digest("hex");
}

async function persistSyntheticContact(input: unknown, idempotencyKey = randomUUID()) {
  const normalized = contactRequestInputSchema.parse(input);
  const fingerprint = fingerprintContactRequest(normalized, syntheticFingerprintSecret);
  const claim = await beginContactSubmission(idempotencyKey, fingerprint);
  if (claim.state !== "claimed") throw new Error(`Unexpected submission claim state: ${claim.state}`);
  try {
    return await createContactRequest(
      input,
      idempotencyKey,
      fingerprint,
      claim.token,
      syntheticSubjectHash(idempotencyKey)
    );
  } catch (error) {
    await releaseContactSubmissionClaim(idempotencyKey, claim.token);
    throw error;
  }
}

after(async () => {
  if (createdIds.length) {
    await admin.job.deleteMany({ where: { id: { in: createdJobIds } } });
    await admin.contactRequest.deleteMany({ where: { id: { in: createdIds } } });
  }
  await Promise.all([admin.$disconnect(), getPrismaClient().$disconnect()]);
});

test("persists only normalized fields and reconnects after disconnect", async () => {
  const input = {
    name: "João de Teste",
    whatsapp: "(98) 98123-4567",
    email: "  JOAO@example.test  ",
    reasonId: "service:tax-analysis",
    serviceId: "tax-analysis",
    notes: "  Mensagem sintética de teste.  ",
    origin: "solution"
  };

  const first = await persistSyntheticContact(input);
  createdIds.push(first.id);
  createdJobIds.push(first.jobId);
  assert.match(first.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.deepEqual(Object.keys(first), ["id", "jobId"]);

  const stored = await admin.contactRequest.findUnique({ where: { id: first.id } });
  assert.ok(stored);
  assert.equal(stored.name, "João de Teste");
  assert.equal(stored.whatsapp, "+5598981234567");
  assert.equal(stored.email, "JOAO@example.test");
  assert.equal(stored.subject, "Análise Fiscal");
  assert.equal(stored.message, "Mensagem sintética de teste.");
  assert.equal(stored.service, "tax-analysis");
  assert.equal(stored.status, "NEW");
  assert.ok(stored.createdAt instanceof Date);
  assert.ok(stored.updatedAt instanceof Date);

  const task = await admin.job.findUnique({ where: { id: first.jobId } });
  assert.ok(task);
  assert.equal(task.jobType, "CONTACT_NOTIFICATION");
  assert.equal(task.status, "PENDING");
  assert.equal(task.attempts, 0);
  assert.deepEqual(task.payload, { contactRequestId: first.id });
  assert.equal(task.contactRequestId, first.id);

  await getPrismaClient().$disconnect();
  const second = await persistSyntheticContact({
    ...input,
    name: "Maria de Teste",
    email: "",
    reasonId: "topic:other",
    serviceId: undefined,
    notes: "",
    origin: "header"
  }, randomUUID());
  createdIds.push(second.id);
  createdJobIds.push(second.jobId);

  const afterReconnect = await admin.contactRequest.findUnique({ where: { id: second.id } });
  assert.ok(afterReconnect);
  assert.equal(afterReconnect.email, null);
  assert.equal(afterReconnect.message, null);
  assert.equal(afterReconnect.service, null);
  assert.equal(afterReconnect.subject, "Outros assuntos");
});

test("PostgreSQL enforces contact constraints independently of Zod", async () => {
  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('A', '+5598981234567', NULL, 'Assunto', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5508981234567', NULL, 'Assunto', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5598981234567', '', 'Assunto', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5598981234567', NULL, '', NULL, 'header', NULL)
  `);

  await assert.rejects(admin.$executeRaw`
    INSERT INTO public.contact_requests (name, whatsapp, email, subject, message, source, service)
    VALUES ('Contato Sintetico', '+5598981234567', NULL, 'Assunto', '', 'header', NULL)
  `);
});

test("contact and notification job commit atomically and notify only after commit", async () => {
  const listener = new Client({ connectionString: adminUrl, connectionTimeoutMillis: 5_000 });
  const notifications: string[] = [];
  listener.on("notification", (notification) => notifications.push(notification.payload ?? ""));
  await listener.connect();
  await listener.query("LISTEN golden_website_jobs");

  const result = await persistSyntheticContact({
    name: "Contato Atômico",
    whatsapp: "(98) 98123-4567",
    reasonId: "topic:other",
    notes: "Dados sintéticos.",
    origin: "other"
  }, randomUUID());
  createdIds.push(result.id);
  createdJobIds.push(result.jobId);

  await new Promise<void>((resolve, reject) => {
    if (notifications.length > 0) return resolve();
    const timeout = setTimeout(() => reject(new Error("PostgreSQL NOTIFY was not received.")), 2_000);
    listener.once("notification", () => {
      clearTimeout(timeout);
      resolve();
    });
  });

  assert.equal(notifications.length, 1);
  assert.equal(notifications[0], "");
  assert.ok(await admin.contactRequest.findUnique({ where: { id: result.id } }));
  assert.ok(await admin.job.findUnique({ where: { id: result.jobId } }));
  await listener.end();
});

test("a task conflict rolls back the new contact and emits no transactional notification", async () => {
  const existingContact = await admin.$queryRaw<Array<{ id: string }>>`
    INSERT INTO public.contact_requests (name, whatsapp, subject, source)
    VALUES ('Contato Sintético', '+5598981234567', 'Assunto de teste', 'other')
    RETURNING id::text AS id
  `;
  const existingContactId = existingContact[0]!.id;
  createdIds.push(existingContactId);
  const idempotencyKey = randomUUID();
  const input = {
    name: "Contato Duplicado",
    whatsapp: "(98) 98123-4567",
    reasonId: "topic:other",
    origin: "other"
  };
  const fingerprint = fingerprintContactRequest(contactRequestInputSchema.parse(input), syntheticFingerprintSecret);
  const claim = await beginContactSubmission(idempotencyKey, fingerprint);
  assert.equal(claim.state, "claimed");
  if (claim.state !== "claimed") throw new Error("The synthetic submission claim was not acquired.");
  const task = await admin.job.create({
    data: {
      jobType: "CONTACT_NOTIFICATION",
      payload: { contactRequestId: existingContactId },
      contactRequestId: existingContactId,
      idempotencyKey: claim.token
    }
  });
  createdJobIds.push(task.id);

  const listener = new Client({ connectionString: adminUrl, connectionTimeoutMillis: 5_000 });
  const notifications: string[] = [];
  listener.on("notification", (notification) => notifications.push(notification.payload ?? ""));
  await listener.connect();
  await listener.query("LISTEN golden_website_jobs");

  const before = await admin.contactRequest.count();
  await assert.rejects(
    createContactRequest(input, idempotencyKey, fingerprint, claim.token, syntheticSubjectHash(idempotencyKey)),
    ContactRequestIdempotencyConflictError
  );
  await releaseContactSubmissionClaim(idempotencyKey, claim.token);
  await new Promise((resolve) => setTimeout(resolve, 150));

  assert.equal(await admin.contactRequest.count(), before);
  assert.deepEqual(notifications, []);
  assert.equal(await admin.job.count({ where: { idempotencyKey: claim.token } }), 1);
  await listener.end();
});

test("a database contact constraint failure cannot leave a task behind", async () => {
  const constraintName = "contact_request_test_reject_name";
  const idempotencyKey = randomUUID();
  await admin.$executeRawUnsafe(`ALTER TABLE public.contact_requests ADD CONSTRAINT ${constraintName} CHECK (name <> 'Rejeitar Teste')`);

  try {
    await assert.rejects(
      persistSyntheticContact({
        name: "Rejeitar Teste",
        whatsapp: "(98) 98123-4567",
        reasonId: "topic:other",
        origin: "other"
      }, idempotencyKey),
      ContactRequestPersistenceError
    );
    assert.equal(await admin.job.count({ where: { idempotencyKey } }), 0);
  } finally {
    await admin.$executeRawUnsafe(`ALTER TABLE public.contact_requests DROP CONSTRAINT IF EXISTS ${constraintName}`);
  }
});

test("a concurrent retry with the same key creates one contact and one pending notification job", async () => {
  const key = randomUUID();
  const input = {
    name: "Concorrência Sintética",
    whatsapp: "(98) 98123-4567",
    reasonId: "topic:other",
    notes: "Uma única intenção de contato.",
    origin: "other"
  };
  const normalized = contactRequestInputSchema.parse(input);
  const fingerprint = fingerprintContactRequest(normalized, syntheticFingerprintSecret);

  const [firstClaim, simultaneousClaim] = await Promise.all([
    beginContactSubmission(key, fingerprint),
    beginContactSubmission(key, fingerprint)
  ]);
  const claimed = firstClaim.state === "claimed" ? firstClaim : simultaneousClaim;
  const waiting = firstClaim.state === "claimed" ? simultaneousClaim : firstClaim;
  assert.equal(claimed.state, "claimed");
  assert.equal(waiting.state, "busy");
  if (claimed.state !== "claimed") throw new Error("The concurrent claim was not acquired.");

  const result = await createContactRequest(
    input,
    key,
    fingerprint,
    claimed.token,
    syntheticSubjectHash(key)
  );
  createdIds.push(result.id);
  createdJobIds.push(result.jobId);

  assert.deepEqual(await beginContactSubmission(key, fingerprint), { state: "committed" });
  const changedFingerprint = fingerprintContactRequest(contactRequestInputSchema.parse({
    ...input,
    name: "Outro Nome Sintético"
  }), syntheticFingerprintSecret);
  assert.deepEqual(await beginContactSubmission(key, changedFingerprint), { state: "conflict" });
  assert.equal(await admin.contactRequest.count({ where: { id: result.id } }), 1);
  assert.equal(await admin.job.count({ where: { contactRequestId: result.id } }), 1);

  const task = await admin.job.findUnique({ where: { id: result.jobId } });
  assert.equal(task?.status, "PENDING");
  assert.equal(task?.attempts, 0);
});

test("accepts a previous fingerprint key during rotation and reuses keys only after the retention window", async () => {
  const key = randomUUID();
  const originalInput = {
    name: "Retenção Sintética",
    whatsapp: "(98) 98123-4567",
    reasonId: "topic:other",
    origin: "other"
  };
  const originalResult = await persistSyntheticContact(originalInput, key);
  createdIds.push(originalResult.id);
  createdJobIds.push(originalResult.jobId);

  const normalizedOriginal = contactRequestInputSchema.parse(originalInput);
  const previousFingerprint = fingerprintContactRequest(normalizedOriginal, syntheticFingerprintSecret);
  const rotatedFingerprint = fingerprintContactRequest(normalizedOriginal, syntheticFingerprintSecret + "-rotated");
  assert.deepEqual(await beginContactSubmission(key, rotatedFingerprint, [rotatedFingerprint, previousFingerprint]), {
    state: "committed"
  });

  await admin.$executeRaw`
    UPDATE public.contact_request_submissions
    SET expires_at = clock_timestamp() - INTERVAL '1 second'
    WHERE idempotency_key = ${key}::uuid
  `;
  const replacementInput = { ...originalInput, name: "Novo Nome Sintético" };
  const normalizedReplacement = contactRequestInputSchema.parse(replacementInput);
  const replacementFingerprint = fingerprintContactRequest(normalizedReplacement, syntheticFingerprintSecret + "-rotated");
  const claim = await beginContactSubmission(key, replacementFingerprint, [replacementFingerprint]);
  assert.equal(claim.state, "claimed");
  if (claim.state !== "claimed") throw new Error("The expired idempotency key was not reusable.");

  const replacement = await createContactRequest(
    replacementInput,
    key,
    claim.fingerprint,
    claim.token,
    syntheticSubjectHash(key)
  );
  createdIds.push(replacement.id);
  createdJobIds.push(replacement.jobId);
  assert.equal(await admin.contactRequest.count({ where: { id: originalResult.id } }), 1);
  assert.equal(await admin.job.count({ where: { contactRequestId: originalResult.id } }), 1);
  assert.equal(await admin.contactRequest.count({ where: { id: replacement.id } }), 1);
});
