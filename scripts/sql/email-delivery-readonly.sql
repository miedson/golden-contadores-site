-- Consultas operacionais somente de leitura. Execute com uma identidade autorizada.

SELECT status, count(*) AS delivery_count, min(created_at) AS oldest_created_at,
  min(reconciliation_at) FILTER (WHERE status = 'INDETERMINATE') AS next_reconciliation_at
FROM public.email_deliveries
GROUP BY status
ORDER BY status;

SELECT id, job_id, status, provider, last_error_code, created_at, updated_at
FROM public.email_deliveries
WHERE status IN ('PENDING', 'WAITING_QUOTA', 'INDETERMINATE')
ORDER BY created_at ASC
LIMIT 100;

-- Uso/reservas locais; não representa o total da conta se outros projetos enviam por ela.
-- Resend renova o diário à meia-noite UTC; Brevo usa uma janela local conservadora de 24h.
-- O limite mensal local do Resend é uma janela conservadora móvel de 30 dias.
SELECT provider,
  sum(recipient_units) FILTER (
    WHERE status <> 'RELEASED'
      AND created_at >= CASE
        WHEN provider = 'RESEND'::public.email_provider
          THEN date_trunc('day', clock_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
        ELSE clock_timestamp() - INTERVAL '24 hours'
      END
  ) AS local_daily_window_units,
  sum(recipient_units) FILTER (
    WHERE status <> 'RELEASED'
      AND created_at > clock_timestamp() - INTERVAL '30 days'
  ) AS local_rolling_30d_units,
  sum(recipient_units) FILTER (
    WHERE status IN ('RESERVED', 'STARTED', 'INDETERMINATE')
  ) AS in_flight_or_uncertain_units,
  count(*) FILTER (WHERE status = 'RESERVED') AS reserved_before_call,
  count(*) FILTER (WHERE status = 'STARTED') AS calls_started,
  count(*) FILTER (WHERE status = 'INDETERMINATE') AS uncertain_reservations
FROM public.email_quota_reservations
GROUP BY provider
ORDER BY provider;

-- Consumo externo observado pelos headers do Resend. Brevo fornece créditos de plano,
-- mas as respostas documentadas não identificam uma contagem diária transacional confiável.
SELECT provider, observed_daily_quota, daily_quota_observed_at,
  observed_monthly_quota, monthly_quota_observed_at,
  circuit_state, consecutive_errors, last_error_code, open_until,
  probe_lease_until, updated_at
FROM public.email_provider_state
ORDER BY provider;

SELECT attempt.id, attempt.delivery_id, attempt.provider, attempt.attempt_number,
  attempt.result_class, attempt.error_code, attempt.started_at, attempt.completed_at,
  reservation.status AS quota_reservation_status, reservation.recipient_units
FROM public.email_delivery_attempts AS attempt
JOIN public.email_quota_reservations AS reservation
  ON reservation.id = attempt.quota_reservation_id
WHERE attempt.status = 'INDETERMINATE'
ORDER BY attempt.created_at ASC
LIMIT 100;

SELECT id, job_id, provider, external_message_id, accepted_at
FROM public.email_deliveries
WHERE status = 'ACCEPTED'
ORDER BY accepted_at DESC
LIMIT 100;

SELECT id, job_id, last_error_code, failed_at
FROM public.email_deliveries
WHERE status = 'FAILED'
ORDER BY failed_at DESC
LIMIT 100;

SELECT delivery_id,
  count(DISTINCT provider) AS providers_attempted,
  count(*) FILTER (WHERE status = 'ACCEPTED') AS accepted_attempts,
  count(*) FILTER (WHERE result_class = 'PROVIDER_RATE_LIMIT') AS rate_limited_attempts,
  max(created_at) AS latest_attempt_at
FROM public.email_delivery_attempts
GROUP BY delivery_id
HAVING count(DISTINCT provider) > 1
ORDER BY latest_attempt_at DESC
LIMIT 100;
