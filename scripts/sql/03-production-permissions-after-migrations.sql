-- Execute conectado ao banco golden_website como website_migrator, após
-- prisma migrate deploy concluir. website_migrator é owner dos objetos criados.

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
