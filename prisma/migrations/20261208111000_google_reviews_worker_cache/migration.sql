ALTER TABLE public.jobs
    ALTER COLUMN contact_request_id DROP NOT NULL;

ALTER TABLE public.jobs
    DROP CONSTRAINT jobs_payload_reference_valid,
    ADD CONSTRAINT jobs_payload_reference_valid CHECK (
      (
        job_type = 'CONTACT_NOTIFICATION'::public.job_type
        AND contact_request_id IS NOT NULL
        AND jsonb_typeof(payload) = 'object'
        AND payload ? 'contactRequestId'
        AND payload - 'contactRequestId' = '{}'::jsonb
        AND payload->>'contactRequestId' = contact_request_id::text
      )
      OR
      (
        job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
        AND contact_request_id IS NULL
        AND jsonb_typeof(payload) = 'object'
        AND payload->>'establishmentKey' = 'golden-contadores'
        AND jsonb_typeof(payload->'cycleId') = 'string'
        AND payload - ARRAY['establishmentKey', 'cycleId'] = '{}'::jsonb
      )
    );

CREATE UNIQUE INDEX jobs_active_google_reviews_establishment_key
    ON public.jobs ((payload->>'establishmentKey'))
    WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
      AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status);

CREATE UNLOGGED TABLE public.google_reviews_snapshots (
    establishment_key VARCHAR(80) NOT NULL,
    snapshot JSONB NOT NULL,
    fetched_at TIMESTAMPTZ(6) NOT NULL,
    expires_at TIMESTAMPTZ(6) NOT NULL,
    format_version INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT google_reviews_snapshots_pkey PRIMARY KEY (establishment_key),
    CONSTRAINT google_reviews_snapshots_retention_valid CHECK (expires_at > fetched_at),
    CONSTRAINT google_reviews_snapshots_format_valid CHECK (format_version = 1),
    CONSTRAINT google_reviews_snapshots_payload_valid CHECK (
      jsonb_typeof(snapshot) = 'object'
      AND jsonb_typeof(snapshot->'reviews') = 'array'
      AND (snapshot->>'rating' IS NULL OR (snapshot->>'rating')::numeric BETWEEN 0 AND 5)
      AND (snapshot->>'userRatingsTotal' IS NULL OR (snapshot->>'userRatingsTotal')::bigint >= 0)
    )
);

CREATE INDEX google_reviews_snapshots_expiry_idx
    ON public.google_reviews_snapshots (expires_at);

CREATE TABLE public.google_reviews_schedules (
    establishment_key VARCHAR(80) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT FALSE,
    interval_hours INTEGER NOT NULL DEFAULT 24,
    state VARCHAR(16) NOT NULL DEFAULT 'IDLE',
    next_run_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    next_attempt_at TIMESTAMPTZ(6),
    current_cycle_id UUID,
    active_job_lock_token UUID,
    attempts_in_cycle INTEGER NOT NULL DEFAULT 0,
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    last_attempt_at TIMESTAMPTZ(6),
    last_success_at TIMESTAMPTZ(6),
    last_error_code VARCHAR(64),
    updated_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT google_reviews_schedules_pkey PRIMARY KEY (establishment_key),
    CONSTRAINT google_reviews_schedules_interval_valid CHECK (interval_hours BETWEEN 6 AND 168),
    CONSTRAINT google_reviews_schedules_state_valid CHECK (
      state IN ('IDLE', 'QUEUED', 'RUNNING', 'RETRY_WAIT', 'COOLDOWN', 'DISABLED')
    ),
    CONSTRAINT google_reviews_schedules_attempts_valid CHECK (
      attempts_in_cycle BETWEEN 0 AND 5 AND consecutive_failures >= 0
    ),
    CONSTRAINT google_reviews_schedules_error_code_valid CHECK (
      last_error_code IS NULL OR last_error_code ~ '^[A-Z0-9_]{1,64}$'
    )
);

CREATE INDEX google_reviews_schedule_due_idx
    ON public.google_reviews_schedules (enabled, next_run_at);

CREATE FUNCTION public.enforce_runtime_job_type() RETURNS trigger
    LANGUAGE plpgsql
AS $$
BEGIN
    IF current_user = 'website_web' AND NEW.job_type <> 'CONTACT_NOTIFICATION'::public.job_type THEN
        RAISE EXCEPTION 'website_web may only insert contact notification jobs';
    END IF;
    IF current_user = 'website_worker' AND NEW.job_type <> 'GOOGLE_REVIEWS_SYNC'::public.job_type THEN
        RAISE EXCEPTION 'website_worker may only insert Google review sync jobs';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER jobs_runtime_job_type_guard
    BEFORE INSERT ON public.jobs
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_runtime_job_type();

REVOKE ALL ON FUNCTION public.enforce_runtime_job_type() FROM PUBLIC;
