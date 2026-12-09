import "server-only";
import type { PrismaClient } from "../../generated/prisma/client";
import { getPrismaClient } from "../../database/prisma";

type RateLimitWriter = Pick<PrismaClient, "$queryRaw">;
export type ContactRateLimitScope = "attempt" | "submission" | "global";
export const CONTACT_SUBMISSION_RATE_LIMIT = 5;
export const CONTACT_GLOBAL_ATTEMPT_RATE_LIMIT = 600;
export const CONTACT_GLOBAL_SUBMISSION_RATE_LIMIT = 100;
export const CONTACT_GLOBAL_RATE_LIMIT_SUBJECT = "0".repeat(64);

export async function consumeContactRateLimit(
  scope: ContactRateLimitScope,
  subjectHash: string,
  limit: number,
  writer: RateLimitWriter = getPrismaClient()
) {
  const rows = await writer.$queryRaw<Array<{ hitCount: number; retryAfter: number }>>`
    WITH expired AS (
      SELECT scope, subject_hash, window_start
      FROM public.contact_rate_limit_buckets
      WHERE expires_at < clock_timestamp()
      ORDER BY expires_at
      LIMIT 100
      FOR UPDATE SKIP LOCKED
    ), deleted AS (
      DELETE FROM public.contact_rate_limit_buckets AS buckets
      USING expired
      WHERE buckets.scope = expired.scope
        AND buckets.subject_hash = expired.subject_hash
        AND buckets.window_start = expired.window_start
        AND buckets.expires_at < clock_timestamp()
      RETURNING 1
    ), cleanup_guard AS (
      SELECT count(*) AS deleted_count FROM deleted
    ), current_window AS (
      SELECT date_bin('10 minutes', clock_timestamp(), TIMESTAMPTZ 'epoch') AS window_start
    ),
    updated AS (
      INSERT INTO public.contact_rate_limit_buckets
        (scope, subject_hash, window_start, hit_count, expires_at)
      SELECT
        ${scope},
        ${subjectHash},
        current_window.window_start,
        1,
        current_window.window_start + INTERVAL '20 minutes'
      FROM current_window CROSS JOIN cleanup_guard
      ON CONFLICT (scope, subject_hash, window_start)
      DO UPDATE SET hit_count = LEAST(contact_rate_limit_buckets.hit_count + 1, ${limit + 1})
      RETURNING hit_count, window_start
    )
    SELECT
      hit_count AS "hitCount",
      GREATEST(1, CEIL(EXTRACT(EPOCH FROM (window_start + INTERVAL '10 minutes' - clock_timestamp()))))::int AS "retryAfter"
    FROM updated
  `;

  if (!rows[0]) throw new Error("Rate limit counter was not updated.");

  return {
    allowed: rows[0].hitCount <= limit,
    retryAfter: Math.max(1, rows[0].retryAfter)
  };
}
