-- Consultas somente de leitura. Execute no banco golden_website com uma
-- identidade administrativa autorizada. Não retornam payload nem dados pessoais.

SELECT
  job_type,
  status,
  count(*) AS task_count,
  min(created_at) AS oldest_created_at,
  min(run_at) FILTER (WHERE status = 'PENDING') AS next_pending_run_at,
  min(locked_until) FILTER (WHERE status = 'PROCESSING') AS earliest_lease_expiry
FROM public.jobs
GROUP BY job_type, status
ORDER BY job_type, status;

SELECT
  count(*) FILTER (WHERE status = 'PENDING' AND run_at <= clock_timestamp()) AS pending_due,
  count(*) FILTER (WHERE status = 'PENDING' AND run_at > clock_timestamp()) AS pending_scheduled,
  count(*) FILTER (WHERE status = 'PROCESSING' AND locked_until <= clock_timestamp()) AS expired_leases,
  count(*) FILTER (WHERE status = 'FAILED') AS terminal_failures
FROM public.jobs;

SELECT
  id,
  job_type,
  status,
  attempts,
  max_attempts,
  run_at,
  locked_until,
  last_error_code,
  last_error_message,
  created_at,
  updated_at,
  completed_at,
  failed_at
FROM public.jobs
WHERE status = 'FAILED'
   OR (status = 'PROCESSING' AND locked_until <= clock_timestamp())
ORDER BY COALESCE(failed_at, locked_until), created_at
LIMIT 100;

SELECT
  job_type,
  last_error_code,
  count(*) AS task_count,
  max(updated_at) AS most_recent_at
FROM public.jobs
WHERE last_error_code IS NOT NULL
GROUP BY job_type, last_error_code
ORDER BY most_recent_at DESC;

SELECT status, count(*) AS email_delivery_count,
  min(created_at) AS oldest_delivery_at
FROM public.email_deliveries
GROUP BY status
ORDER BY status;
