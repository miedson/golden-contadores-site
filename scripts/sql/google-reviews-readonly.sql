-- Execute como identidade administrativa autorizada no banco do site.
-- Consultas operacionais sanitizadas: não retornam payload, comentário, autor ou credenciais.

SELECT
  establishment_key,
  enabled,
  interval_hours,
  state,
  last_attempt_at,
  last_success_at,
  next_run_at,
  next_attempt_at,
  attempts_in_cycle,
  consecutive_failures,
  last_error_code,
  updated_at
FROM public.google_reviews_schedules
ORDER BY establishment_key;

SELECT
  establishment_key,
  fetched_at,
  expires_at,
  format_version,
  expires_at <= clock_timestamp() AS expired
FROM public.google_reviews_snapshots
ORDER BY establishment_key;

SELECT
  job_type,
  status,
  count(*) AS jobs,
  min(run_at) AS earliest_run_at,
  min(created_at) AS oldest_created_at,
  max(attempts) AS maximum_attempts
FROM public.jobs
WHERE job_type = 'GOOGLE_REVIEWS_SYNC'::public.job_type
  AND status IN ('PENDING'::public.job_status, 'PROCESSING'::public.job_status)
GROUP BY job_type, status
ORDER BY job_type, status;
