import "dotenv/config";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";
import { getPrismaClient } from "../../database/prisma";
import {
  consumeContactRateLimit,
  CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
  CONTACT_GLOBAL_SUBMISSION_RATE_LIMIT
} from "./contact-rate-limit";

const adminUrl = process.env.TEST_DATABASE_ADMIN_URL;
const webUrl = process.env.DATABASE_URL;
if (!adminUrl || !webUrl) {
  throw new Error("TEST_DATABASE_ADMIN_URL e DATABASE_URL são necessárias para os testes locais de rate limit.");
}

const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: adminUrl }) });
const web = getPrismaClient();
const secondWeb = new PrismaClient({ adapter: new PrismaPg({ connectionString: webUrl }) });
const testHashes: string[] = [];

function subjectHash(label: string) {
  const value = createHash("sha256").update("synthetic-rate-limit-test\0").update(label).update(randomUUID()).digest("hex");
  testHashes.push(value);
  return value;
}

after(async () => {
  if (testHashes.length) {
    await admin.$executeRaw`DELETE FROM public.contact_rate_limit_buckets WHERE subject_hash = ANY(${testHashes}::text[])`;
  }
  await Promise.all([admin.$disconnect(), web.$disconnect(), secondWeb.$disconnect()]);
});

test("allows five new requests per fixed window and returns bounded Retry-After at the limit", async () => {
  const hash = subjectHash("five-per-window");
  for (let index = 0; index < 5; index += 1) {
    const result = await consumeContactRateLimit("submission", hash, 5, web);
    assert.equal(result.allowed, true);
  }

  const limited = await consumeContactRateLimit("submission", hash, 5, web);
  assert.equal(limited.allowed, false);
  assert.ok(limited.retryAfter >= 1 && limited.retryAfter <= 600);
});

test("uses separate ten-minute windows and removes expired buckets with a bounded cleanup", async () => {
  const hash = subjectHash("window-boundary");
  await admin.$executeRaw`
    WITH prior_window AS (
      SELECT date_bin('10 minutes', clock_timestamp(), TIMESTAMPTZ 'epoch') - INTERVAL '10 minutes' AS starts_at
    )
    INSERT INTO public.contact_rate_limit_buckets (scope, subject_hash, window_start, hit_count, expires_at)
    SELECT 'attempt', ${hash}, starts_at, 4, starts_at + INTERVAL '20 minutes' FROM prior_window
  `;
  assert.equal((await consumeContactRateLimit("attempt", hash, 20, web)).allowed, true);
  const windows = await admin.$queryRaw<Array<{ count: number }>>`
    SELECT count(*)::int AS count
    FROM public.contact_rate_limit_buckets
    WHERE subject_hash = ${hash}
  `;
  assert.equal(windows[0]?.count, 2);

  const expiredHash = subjectHash("expired-cleanup");
  await admin.$executeRaw`
    INSERT INTO public.contact_rate_limit_buckets (scope, subject_hash, window_start, hit_count, expires_at)
    VALUES ('attempt', ${expiredHash}, clock_timestamp() - INTERVAL '30 minutes', 1, clock_timestamp() - INTERVAL '1 second')
  `;
  await consumeContactRateLimit("attempt", subjectHash("cleanup-trigger"), 20, web);
  const expired = await admin.$queryRaw<Array<{ count: number }>>`
    SELECT count(*)::int AS count
    FROM public.contact_rate_limit_buckets
    WHERE subject_hash = ${expiredHash}
  `;
  assert.equal(expired[0]?.count, 0);
});

test("concurrent requests from separate web clients share one atomic counter", async () => {
  const hash = subjectHash("two-instances");
  const results = await Promise.all(Array.from({ length: 20 }, (_, index) =>
    consumeContactRateLimit("attempt", hash, 5, index % 2 === 0 ? web : secondWeb)
  ));

  assert.equal(results.filter((result) => result.allowed).length, 5);
  assert.equal(results.filter((result) => !result.allowed).length, 15);
});

test("the global submission limit spans clients and remains separate from per-submitter keys", async () => {
  await admin.$executeRaw`
    DELETE FROM public.contact_rate_limit_buckets
    WHERE scope = 'global' AND subject_hash = ${CONTACT_GLOBAL_RATE_LIMIT_SUBJECT}
  `;

  try {
    for (let index = 0; index < CONTACT_GLOBAL_SUBMISSION_RATE_LIMIT; index += 1) {
      const result = await consumeContactRateLimit(
        "global",
        CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
        CONTACT_GLOBAL_SUBMISSION_RATE_LIMIT,
        index % 2 === 0 ? web : secondWeb
      );
      assert.equal(result.allowed, true);
    }

    const limited = await consumeContactRateLimit(
      "global",
      CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
      CONTACT_GLOBAL_SUBMISSION_RATE_LIMIT,
      secondWeb
    );
    assert.equal(limited.allowed, false);
    assert.ok(limited.retryAfter >= 1 && limited.retryAfter <= 600);
  } finally {
    await admin.$executeRaw`
      DELETE FROM public.contact_rate_limit_buckets
      WHERE scope = 'global' AND subject_hash = ${CONTACT_GLOBAL_RATE_LIMIT_SUBJECT}
    `;
  }
});

test("the global attempt bucket persists all 600 allowed attempts and the limiting hit", async () => {
  await admin.$executeRaw`
    DELETE FROM public.contact_rate_limit_buckets
    WHERE scope = 'attempt' AND subject_hash = ${CONTACT_GLOBAL_RATE_LIMIT_SUBJECT}
  `;

  try {
    await admin.$executeRaw`
      INSERT INTO public.contact_rate_limit_buckets (scope, subject_hash, window_start, hit_count, expires_at)
      SELECT 'attempt', ${CONTACT_GLOBAL_RATE_LIMIT_SUBJECT},
        date_bin('10 minutes', clock_timestamp(), TIMESTAMPTZ 'epoch'),
        599, date_bin('10 minutes', clock_timestamp(), TIMESTAMPTZ 'epoch') + INTERVAL '20 minutes'
    `;

    const lastAllowed = await consumeContactRateLimit(
      "attempt",
      CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
      600,
      web
    );
    assert.equal(lastAllowed.allowed, true);
    assert.ok(lastAllowed.retryAfter >= 1 && lastAllowed.retryAfter <= 600);

    const firstLimited = await consumeContactRateLimit(
      "attempt",
      CONTACT_GLOBAL_RATE_LIMIT_SUBJECT,
      600,
      secondWeb
    );
    assert.equal(firstLimited.allowed, false);
    assert.ok(firstLimited.retryAfter >= 1 && firstLimited.retryAfter <= 600);

    const [bucket] = await admin.$queryRaw<Array<{ hitCount: number }>>`
      SELECT hit_count AS "hitCount"
      FROM public.contact_rate_limit_buckets
      WHERE scope = 'attempt' AND subject_hash = ${CONTACT_GLOBAL_RATE_LIMIT_SUBJECT}
    `;
    assert.equal(bucket?.hitCount, 601);
  } finally {
    await admin.$executeRaw`
      DELETE FROM public.contact_rate_limit_buckets
      WHERE scope = 'attempt' AND subject_hash = ${CONTACT_GLOBAL_RATE_LIMIT_SUBJECT}
    `;
  }
});
