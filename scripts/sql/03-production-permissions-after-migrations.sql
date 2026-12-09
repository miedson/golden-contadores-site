-- Applied by the migrations service after every successful prisma migrate deploy.
-- website_migrator owns these objects and can manage their ACLs without superuser.
-- New public objects require explicit ACLs here and an entry in the fail-closed
-- coverage lists at the bottom of this file.

REVOKE ALL ON TABLE public.contact_requests
  FROM PUBLIC, website_web, website_worker;
REVOKE SELECT (id, name, whatsapp, email, subject, message, source, service, status, created_at, updated_at),
       INSERT (name, whatsapp, email, subject, message, source, service, status, created_at, updated_at),
       UPDATE (id, name, whatsapp, email, subject, message, source, service, status, created_at, updated_at)
  ON TABLE public.contact_requests
  FROM PUBLIC, website_web, website_worker;

GRANT INSERT (name, whatsapp, email, subject, message, source, service)
  ON TABLE public.contact_requests TO website_web;
GRANT SELECT (id)
  ON TABLE public.contact_requests TO website_web;

REVOKE ALL ON TABLE public._prisma_migrations
  FROM PUBLIC, website_web, website_worker;

REVOKE ALL ON TABLE public.jobs
  FROM PUBLIC, website_web, website_worker;
REVOKE SELECT (id, job_type, status, payload, contact_request_id, idempotency_key, attempts, max_attempts,
               run_at, locked_at, locked_until, locked_by, lock_token, last_error_code, last_error_message,
               created_at, updated_at, completed_at, failed_at),
       INSERT (job_type, status, payload, contact_request_id, idempotency_key, attempts, max_attempts,
               run_at, locked_at, locked_until, locked_by, lock_token, last_error_code, last_error_message,
               created_at, updated_at, completed_at, failed_at),
       UPDATE (id, job_type, status, payload, contact_request_id, idempotency_key, attempts, max_attempts,
               run_at, locked_at, locked_until, locked_by, lock_token, last_error_code, last_error_message,
               created_at, updated_at, completed_at, failed_at)
  ON TABLE public.jobs
  FROM PUBLIC, website_web, website_worker;

GRANT SELECT (id, job_type, status, payload, contact_request_id, idempotency_key)
  ON TABLE public.jobs TO website_web;
GRANT INSERT (job_type, payload, contact_request_id, idempotency_key, max_attempts, run_at, created_at, updated_at)
  ON TABLE public.jobs TO website_web;

GRANT SELECT ON TABLE public.jobs TO website_worker;
GRANT UPDATE (status, attempts, run_at, locked_at, locked_until, locked_by, lock_token,
              last_error_code, last_error_message, updated_at, completed_at, failed_at)
  ON TABLE public.jobs TO website_worker;
GRANT INSERT (job_type, status, payload, contact_request_id, idempotency_key,
              max_attempts, run_at, created_at, updated_at)
  ON TABLE public.jobs TO website_worker;

REVOKE ALL ON TABLE public.google_reviews_snapshots
  FROM PUBLIC, website_web, website_worker;
REVOKE SELECT (establishment_key, snapshot, fetched_at, expires_at, format_version),
       INSERT (establishment_key, snapshot, fetched_at, expires_at, format_version),
       UPDATE (establishment_key, snapshot, fetched_at, expires_at, format_version)
  ON TABLE public.google_reviews_snapshots
  FROM PUBLIC, website_web, website_worker;
REVOKE DELETE ON TABLE public.google_reviews_snapshots
  FROM PUBLIC, website_web, website_worker;
GRANT SELECT (establishment_key, snapshot, fetched_at, expires_at, format_version)
  ON TABLE public.google_reviews_snapshots TO website_web;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON TABLE public.google_reviews_snapshots TO website_worker;

REVOKE ALL ON TABLE public.google_reviews_schedules
  FROM PUBLIC, website_web, website_worker;
REVOKE SELECT (establishment_key, enabled, interval_hours, state, next_run_at, next_attempt_at,
               current_cycle_id, active_job_lock_token, attempts_in_cycle, consecutive_failures,
               last_attempt_at, last_success_at, last_error_code, updated_at),
       INSERT (establishment_key, enabled, interval_hours, state, next_run_at, next_attempt_at,
               current_cycle_id, active_job_lock_token, attempts_in_cycle, consecutive_failures,
               last_attempt_at, last_success_at, last_error_code, updated_at),
       UPDATE (establishment_key, enabled, interval_hours, state, next_run_at, next_attempt_at,
               current_cycle_id, active_job_lock_token, attempts_in_cycle, consecutive_failures,
               last_attempt_at, last_success_at, last_error_code, updated_at)
  ON TABLE public.google_reviews_schedules
  FROM PUBLIC, website_web, website_worker;
REVOKE DELETE ON TABLE public.google_reviews_schedules
  FROM PUBLIC, website_web, website_worker;
GRANT SELECT, INSERT, UPDATE
  ON TABLE public.google_reviews_schedules TO website_worker;

REVOKE ALL ON TABLE public.email_deliveries, public.email_delivery_attempts,
  public.email_quota_reservations, public.email_provider_state
  FROM PUBLIC, website_web, website_worker;

GRANT SELECT (id, name, whatsapp, email, subject, message, source, service, created_at)
  ON TABLE public.contact_requests TO website_worker;

GRANT SELECT (id, notification_type, contact_request_id, job_id, idempotency_key,
              status, provider, external_message_id, template_version, last_error_code,
              reconciliation_at, created_at, updated_at, accepted_at, failed_at)
  ON TABLE public.email_deliveries TO website_worker;
GRANT INSERT (notification_type, contact_request_id, job_id, idempotency_key, status,
              template_version)
  ON TABLE public.email_deliveries TO website_worker;
GRANT UPDATE (status, provider, external_message_id, last_error_code, reconciliation_at,
              updated_at, accepted_at, failed_at)
  ON TABLE public.email_deliveries TO website_worker;

GRANT SELECT (id, delivery_id, provider, attempt_number, idempotency_key, payload_fingerprint, replay_count, status,
              result_class, external_message_id, error_code, quota_reservation_id,
              started_at, completed_at, duration_ms, created_at)
  ON TABLE public.email_delivery_attempts TO website_worker;
GRANT INSERT (delivery_id, provider, attempt_number, idempotency_key, payload_fingerprint, status,
              quota_reservation_id)
  ON TABLE public.email_delivery_attempts TO website_worker;
GRANT UPDATE (status, result_class, external_message_id, error_code, replay_count, started_at,
              completed_at, duration_ms)
  ON TABLE public.email_delivery_attempts TO website_worker;

GRANT SELECT (id, provider, recipient_units, status, created_at, updated_at)
  ON TABLE public.email_quota_reservations TO website_worker;
GRANT INSERT (provider, recipient_units, status)
  ON TABLE public.email_quota_reservations TO website_worker;
GRANT UPDATE (status, updated_at)
  ON TABLE public.email_quota_reservations TO website_worker;

GRANT SELECT (provider, circuit_state, consecutive_errors, last_error_code, observed_daily_quota,
              daily_quota_observed_at, observed_monthly_quota, monthly_quota_observed_at,
              open_until, probe_lease_until, updated_at)
  ON TABLE public.email_provider_state TO website_worker;
GRANT UPDATE (circuit_state, consecutive_errors, last_error_code, observed_daily_quota,
              daily_quota_observed_at, observed_monthly_quota, monthly_quota_observed_at,
              open_until, probe_lease_until, updated_at)
  ON TABLE public.email_provider_state TO website_worker;

REVOKE ALL ON TABLE public.contact_request_submissions
  FROM PUBLIC, website_web, website_worker;
REVOKE SELECT (idempotency_key, fingerprint, status, claim_token, lease_expires_at, contact_request_id, created_at, expires_at, updated_at),
       INSERT (idempotency_key, fingerprint, status, claim_token, lease_expires_at, contact_request_id, created_at, expires_at, updated_at),
       UPDATE (idempotency_key, fingerprint, status, claim_token, lease_expires_at, contact_request_id, created_at, expires_at, updated_at)
  ON TABLE public.contact_request_submissions
  FROM PUBLIC, website_web, website_worker;
GRANT SELECT (idempotency_key, fingerprint, status, claim_token, lease_expires_at, expires_at)
  ON TABLE public.contact_request_submissions TO website_web;
GRANT INSERT (idempotency_key, fingerprint, status, claim_token, lease_expires_at, expires_at)
  ON TABLE public.contact_request_submissions TO website_web;
GRANT UPDATE (fingerprint, status, claim_token, lease_expires_at, contact_request_id, created_at, expires_at, updated_at)
  ON TABLE public.contact_request_submissions TO website_web;
GRANT DELETE ON TABLE public.contact_request_submissions TO website_web;

REVOKE ALL ON TABLE public.contact_rate_limit_buckets
  FROM PUBLIC, website_web, website_worker;
REVOKE SELECT (scope, subject_hash, window_start, hit_count, expires_at),
       INSERT (scope, subject_hash, window_start, hit_count, expires_at),
       UPDATE (scope, subject_hash, window_start, hit_count, expires_at)
  ON TABLE public.contact_rate_limit_buckets
  FROM PUBLIC, website_web, website_worker;
GRANT SELECT (scope, subject_hash, window_start, hit_count, expires_at)
  ON TABLE public.contact_rate_limit_buckets TO website_web;
GRANT INSERT (scope, subject_hash, window_start, hit_count, expires_at)
  ON TABLE public.contact_rate_limit_buckets TO website_web;
GRANT UPDATE (hit_count)
  ON TABLE public.contact_rate_limit_buckets TO website_web;
GRANT DELETE ON TABLE public.contact_rate_limit_buckets TO website_web;

GRANT USAGE ON TYPE public.job_type, public.job_status, public.contact_submission_status TO website_web;
GRANT USAGE ON TYPE public.job_type, public.job_status TO website_worker;
GRANT USAGE ON TYPE public.email_provider, public.email_delivery_status,
  public.email_attempt_status, public.email_quota_reservation_status,
  public.email_circuit_state TO website_worker;

REVOKE ALL ON FUNCTION public.enforce_job_transition()
  FROM PUBLIC, website_web, website_worker;
REVOKE ALL ON FUNCTION public.enforce_runtime_job_type()
  FROM PUBLIC, website_web, website_worker;

-- Fail closed when a migration introduces a public relation, sequence, or
-- routine without a reviewed entry in this permission matrix.
DO $$
DECLARE
  unclassified_relations text;
  unclassified_routines text;
  unclassified_types text;
BEGIN
  SELECT string_agg(format('%I (relkind %s)', cls.relname, cls.relkind), ', ')
    INTO unclassified_relations
  FROM pg_class AS cls
  JOIN pg_namespace AS ns ON ns.oid = cls.relnamespace
  WHERE ns.nspname = 'public'
    AND cls.relkind IN ('r', 'p', 'S', 'v', 'm', 'f')
    AND cls.relname <> ALL (ARRAY[
      '_prisma_migrations',
      'contact_requests',
      'jobs',
      'contact_request_submissions',
      'contact_rate_limit_buckets',
      'email_deliveries',
      'email_delivery_attempts',
      'email_quota_reservations',
      'email_provider_state',
      'google_reviews_snapshots',
      'google_reviews_schedules'
    ]::text[]);

  IF unclassified_relations IS NOT NULL THEN
    RAISE EXCEPTION 'Unclassified public relations need explicit runtime ACLs: %', unclassified_relations;
  END IF;

  SELECT string_agg(format('%I(%s)', proc.proname, pg_get_function_identity_arguments(proc.oid)), ', ')
    INTO unclassified_routines
  FROM pg_proc AS proc
  JOIN pg_namespace AS ns ON ns.oid = proc.pronamespace
  WHERE ns.nspname = 'public'
    AND proc.prokind IN ('f', 'p')
    AND NOT (
      (proc.proname = 'enforce_job_transition' AND pg_get_function_identity_arguments(proc.oid) = '')
      OR (proc.proname = 'enforce_runtime_job_type' AND pg_get_function_identity_arguments(proc.oid) = '')
    );

  IF unclassified_routines IS NOT NULL THEN
    RAISE EXCEPTION 'Unclassified public routines need explicit runtime ACLs: %', unclassified_routines;
  END IF;

  SELECT string_agg(format('%I (type %s)', typ.typname, typ.typtype), ', ')
    INTO unclassified_types
  FROM pg_type AS typ
  JOIN pg_namespace AS ns ON ns.oid = typ.typnamespace
  WHERE ns.nspname = 'public'
    AND typ.typtype IN ('e', 'd', 'r')
    AND typ.typname <> ALL (ARRAY[
      'contact_request_source',
      'contact_request_status',
      'job_type',
      'job_status',
      'contact_submission_status',
      'email_provider',
      'email_delivery_status',
      'email_attempt_status',
      'email_quota_reservation_status',
      'email_circuit_state'
    ]::text[]);

  IF unclassified_types IS NOT NULL THEN
    RAISE EXCEPTION 'Unclassified public types need explicit runtime ACLs: %', unclassified_types;
  END IF;
END;
$$;
