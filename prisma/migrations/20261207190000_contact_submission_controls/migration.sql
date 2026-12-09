CREATE TYPE "contact_submission_status" AS ENUM ('VERIFYING', 'COMMITTED');

CREATE TABLE "contact_request_submissions" (
    "idempotency_key" UUID NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "status" "contact_submission_status" NOT NULL DEFAULT 'VERIFYING',
    "claim_token" UUID,
    "lease_expires_at" TIMESTAMPTZ(6),
    "contact_request_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(6) NOT NULL DEFAULT (CURRENT_TIMESTAMP + INTERVAL '7 days'),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contact_request_submissions_pkey" PRIMARY KEY ("idempotency_key"),
    CONSTRAINT "contact_request_submissions_fingerprint_check" CHECK ("fingerprint" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "contact_request_submissions_state_check" CHECK (
      ("status" = 'VERIFYING' AND "claim_token" IS NOT NULL AND "lease_expires_at" IS NOT NULL AND "contact_request_id" IS NULL)
      OR
      ("status" = 'COMMITTED' AND "claim_token" IS NULL AND "lease_expires_at" IS NULL AND "contact_request_id" IS NOT NULL)
    ),
    CONSTRAINT "contact_request_submissions_contact_request_id_key" UNIQUE ("contact_request_id"),
    CONSTRAINT "contact_request_submissions_contact_request_id_fkey"
      FOREIGN KEY ("contact_request_id") REFERENCES "contact_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "contact_request_submissions_expiry_idx"
  ON "contact_request_submissions"("expires_at");

ALTER TABLE "contact_request_submissions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contact_submissions_web_select"
  ON "contact_request_submissions" FOR SELECT TO "website_web" USING (true);
CREATE POLICY "contact_submissions_web_insert"
  ON "contact_request_submissions" FOR INSERT TO "website_web"
  WITH CHECK ("status" = 'VERIFYING' AND "contact_request_id" IS NULL);
CREATE POLICY "contact_submissions_web_update"
  ON "contact_request_submissions" FOR UPDATE TO "website_web"
  USING ("status" = 'VERIFYING' OR "expires_at" < clock_timestamp())
  WITH CHECK ("status" IN ('VERIFYING', 'COMMITTED'));
CREATE POLICY "contact_submissions_web_delete_claims"
  ON "contact_request_submissions" FOR DELETE TO "website_web"
  USING ("expires_at" < clock_timestamp());

CREATE TABLE "contact_rate_limit_buckets" (
    "scope" VARCHAR(16) NOT NULL,
    "subject_hash" VARCHAR(64) NOT NULL,
    "window_start" TIMESTAMPTZ(6) NOT NULL,
    "hit_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "contact_rate_limit_buckets_pkey" PRIMARY KEY ("scope", "subject_hash", "window_start"),
    CONSTRAINT "contact_rate_limit_buckets_scope_check" CHECK ("scope" IN ('attempt', 'submission')),
    CONSTRAINT "contact_rate_limit_buckets_subject_hash_check" CHECK ("subject_hash" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "contact_rate_limit_buckets_hit_count_check" CHECK ("hit_count" BETWEEN 1 AND 21)
);

CREATE INDEX "contact_rate_limit_buckets_expiry_idx"
  ON "contact_rate_limit_buckets"("expires_at");

ALTER TABLE "contact_rate_limit_buckets" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "contact_rate_limits_web_select"
  ON "contact_rate_limit_buckets" FOR SELECT TO "website_web" USING (true);
CREATE POLICY "contact_rate_limits_web_insert"
  ON "contact_rate_limit_buckets" FOR INSERT TO "website_web" WITH CHECK (true);
CREATE POLICY "contact_rate_limits_web_update"
  ON "contact_rate_limit_buckets" FOR UPDATE TO "website_web" USING (true) WITH CHECK (true);
CREATE POLICY "contact_rate_limits_web_delete_expired"
  ON "contact_rate_limit_buckets" FOR DELETE TO "website_web"
  USING ("expires_at" < clock_timestamp());
