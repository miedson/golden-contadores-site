CREATE TYPE "job_type" AS ENUM ('CONTACT_NOTIFICATION');
CREATE TYPE "job_status" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE "jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "job_type" "job_type" NOT NULL,
    "status" "job_status" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB NOT NULL,
    "contact_request_id" UUID NOT NULL,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "run_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "locked_at" TIMESTAMPTZ(6),
    "locked_until" TIMESTAMPTZ(6),
    "locked_by" VARCHAR(100),
    "lock_token" UUID,
    "last_error_code" VARCHAR(64),
    "last_error_message" VARCHAR(400),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(6),
    "failed_at" TIMESTAMPTZ(6),

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "jobs_contact_request_fkey"
        FOREIGN KEY ("contact_request_id")
        REFERENCES "contact_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "jobs_idempotency_key_key" UNIQUE ("idempotency_key"),
    CONSTRAINT "jobs_type_contact_request_key" UNIQUE ("job_type", "contact_request_id"),
    CONSTRAINT "jobs_attempts_valid"
        CHECK ("max_attempts" BETWEEN 1 AND 100 AND "attempts" BETWEEN 0 AND "max_attempts"),
    CONSTRAINT "jobs_payload_reference_valid"
        CHECK (
          jsonb_typeof("payload") = 'object'
          AND "payload" ? 'contactRequestId'
          AND "payload" - 'contactRequestId' = '{}'::jsonb
          AND "payload"->>'contactRequestId' = "contact_request_id"::text
        ),
    CONSTRAINT "jobs_lease_fields_match_status"
        CHECK (
          (
            "status" = 'PROCESSING'
            AND "locked_at" IS NOT NULL
            AND "locked_until" IS NOT NULL
            AND "locked_by" IS NOT NULL
            AND btrim("locked_by") <> ''
            AND "lock_token" IS NOT NULL
            AND "locked_until" > "locked_at"
            AND "completed_at" IS NULL
            AND "failed_at" IS NULL
            AND "attempts" > 0
          )
          OR
          (
            "status" <> 'PROCESSING'
            AND "locked_at" IS NULL
            AND "locked_until" IS NULL
            AND "locked_by" IS NULL
            AND "lock_token" IS NULL
          )
        ),
    CONSTRAINT "jobs_terminal_timestamps_match_status"
        CHECK (
          ("status" = 'COMPLETED' AND "completed_at" IS NOT NULL AND "failed_at" IS NULL AND "attempts" > 0)
          OR ("status" = 'FAILED' AND "failed_at" IS NOT NULL AND "completed_at" IS NULL AND "attempts" > 0)
          OR ("status" IN ('PENDING', 'PROCESSING') AND "completed_at" IS NULL AND "failed_at" IS NULL)
        ),
    CONSTRAINT "jobs_pending_has_attempts_left"
        CHECK ("status" <> 'PENDING' OR "attempts" < "max_attempts"),
    CONSTRAINT "jobs_error_code_sanitized"
        CHECK ("last_error_code" IS NULL OR "last_error_code" ~ '^[A-Z0-9_]{1,64}$')
);

CREATE INDEX "jobs_pending_eligibility_idx"
    ON "jobs" ("run_at", "created_at", "id")
    WHERE "status" = 'PENDING';

CREATE INDEX "jobs_processing_lease_idx"
    ON "jobs" ("locked_until", "id")
    WHERE "status" = 'PROCESSING';

CREATE INDEX "jobs_status_created_idx"
    ON "jobs" ("status", "created_at" DESC);

CREATE FUNCTION public.enforce_job_transition() RETURNS trigger
    LANGUAGE plpgsql
AS $$
BEGIN
    IF ROW(NEW."job_type", NEW."payload", NEW."contact_request_id", NEW."idempotency_key", NEW."max_attempts", NEW."created_at")
       IS DISTINCT FROM
       ROW(OLD."job_type", OLD."payload", OLD."contact_request_id", OLD."idempotency_key", OLD."max_attempts", OLD."created_at") THEN
        RAISE EXCEPTION 'job definition fields are immutable';
    END IF;

    IF OLD."status" IN ('COMPLETED', 'FAILED') AND NEW."status" <> OLD."status" THEN
        RAISE EXCEPTION 'terminal jobs cannot transition to another state';
    END IF;

    IF OLD."status" = 'PENDING' AND NEW."status" NOT IN ('PENDING', 'PROCESSING') THEN
        RAISE EXCEPTION 'invalid job transition from PENDING';
    END IF;

    IF OLD."status" = 'PROCESSING' AND NEW."status" NOT IN ('PROCESSING', 'PENDING', 'COMPLETED', 'FAILED') THEN
        RAISE EXCEPTION 'invalid job transition from PROCESSING';
    END IF;

    IF OLD."status" = 'PROCESSING' AND NEW."status" = 'PROCESSING' AND (
        NEW."lock_token" IS DISTINCT FROM OLD."lock_token"
        OR NEW."locked_by" IS DISTINCT FROM OLD."locked_by"
        OR NEW."locked_at" IS DISTINCT FROM OLD."locked_at"
        OR NEW."attempts" <> OLD."attempts"
        OR NEW."locked_until" <= OLD."locked_until"
        OR OLD."locked_until" <= clock_timestamp()
    ) THEN
        RAISE EXCEPTION 'invalid job lease renewal';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER "jobs_transition_guard"
    BEFORE UPDATE ON "jobs"
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_job_transition();

REVOKE ALL ON FUNCTION public.enforce_job_transition() FROM PUBLIC;
