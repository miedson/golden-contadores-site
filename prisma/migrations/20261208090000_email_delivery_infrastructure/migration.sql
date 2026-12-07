ALTER TABLE public.contact_rate_limit_buckets
  DROP CONSTRAINT contact_rate_limit_buckets_scope_check,
  ADD CONSTRAINT contact_rate_limit_buckets_scope_check CHECK (scope IN ('attempt', 'submission', 'global'));
ALTER TABLE public.contact_rate_limit_buckets
  DROP CONSTRAINT contact_rate_limit_buckets_hit_count_check,
  ADD CONSTRAINT contact_rate_limit_buckets_hit_count_check CHECK (hit_count BETWEEN 1 AND 101);

CREATE TYPE public.email_provider AS ENUM ('BREVO', 'RESEND');
CREATE TYPE public.email_delivery_status AS ENUM (
  'PENDING', 'WAITING_QUOTA', 'PROCESSING', 'ACCEPTED', 'INDETERMINATE', 'FAILED'
);
CREATE TYPE public.email_attempt_status AS ENUM (
  'RESERVED', 'STARTED', 'ACCEPTED', 'REJECTED', 'INDETERMINATE'
);
CREATE TYPE public.email_quota_reservation_status AS ENUM (
  'RESERVED', 'STARTED', 'CONSUMED', 'INDETERMINATE', 'RELEASED'
);
CREATE TYPE public.email_circuit_state AS ENUM ('CLOSED', 'OPEN', 'HALF_OPEN');

CREATE TABLE public.email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_type varchar(64) NOT NULL,
  contact_request_id uuid NOT NULL REFERENCES public.contact_requests(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  job_id uuid NOT NULL UNIQUE REFERENCES public.jobs(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  idempotency_key varchar(128) NOT NULL UNIQUE,
  status public.email_delivery_status NOT NULL DEFAULT 'PENDING',
  provider public.email_provider,
  external_message_id varchar(255),
  template_version varchar(64) NOT NULL,
  last_error_code varchar(64),
  reconciliation_at timestamptz(6),
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  accepted_at timestamptz(6),
  failed_at timestamptz(6),
  CONSTRAINT email_deliveries_intent_key UNIQUE (notification_type, contact_request_id),
  CONSTRAINT email_deliveries_terminal_dates_check CHECK (
    (status <> 'ACCEPTED' OR (accepted_at IS NOT NULL AND provider IS NOT NULL AND external_message_id IS NOT NULL))
    AND (status <> 'FAILED' OR failed_at IS NOT NULL)
  )
);

CREATE TABLE public.email_quota_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider public.email_provider NOT NULL,
  recipient_units integer NOT NULL CHECK (recipient_units > 0),
  status public.email_quota_reservation_status NOT NULL DEFAULT 'RESERVED',
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT email_quota_reservations_updated_check CHECK (updated_at >= created_at)
);

CREATE TABLE public.email_delivery_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delivery_id uuid NOT NULL REFERENCES public.email_deliveries(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  provider public.email_provider NOT NULL,
  attempt_number integer NOT NULL CHECK (attempt_number > 0),
  idempotency_key varchar(128) NOT NULL,
  replay_count integer NOT NULL DEFAULT 0 CHECK (replay_count BETWEEN 0 AND 2),
  status public.email_attempt_status NOT NULL DEFAULT 'RESERVED',
  result_class varchar(40),
  external_message_id varchar(255),
  error_code varchar(64),
  quota_reservation_id uuid NOT NULL UNIQUE REFERENCES public.email_quota_reservations(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  started_at timestamptz(6),
  completed_at timestamptz(6),
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  created_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT email_delivery_attempts_identity_key UNIQUE (delivery_id, attempt_number),
  CONSTRAINT email_delivery_attempts_provider_key UNIQUE (provider, idempotency_key),
  CONSTRAINT email_delivery_attempts_result_check CHECK (
    (status <> 'STARTED' OR started_at IS NOT NULL)
    AND (status <> 'ACCEPTED' OR (started_at IS NOT NULL AND completed_at IS NOT NULL AND external_message_id IS NOT NULL))
    AND (status <> 'REJECTED' OR completed_at IS NOT NULL)
    AND (status <> 'INDETERMINATE' OR (started_at IS NOT NULL AND completed_at IS NOT NULL))
  )
);

ALTER TABLE public.email_delivery_attempts
  ADD CONSTRAINT email_attempt_reservation_provider_check
  CHECK (provider IN ('BREVO', 'RESEND'));

CREATE TABLE public.email_provider_state (
  provider public.email_provider PRIMARY KEY,
  circuit_state public.email_circuit_state NOT NULL DEFAULT 'CLOSED',
  consecutive_errors integer NOT NULL DEFAULT 0 CHECK (consecutive_errors >= 0),
  last_error_code varchar(64),
  observed_daily_quota integer CHECK (observed_daily_quota IS NULL OR observed_daily_quota >= 0),
  daily_quota_observed_at timestamptz(6),
  observed_monthly_quota integer CHECK (observed_monthly_quota IS NULL OR observed_monthly_quota >= 0),
  monthly_quota_observed_at timestamptz(6),
  open_until timestamptz(6),
  probe_lease_until timestamptz(6),
  updated_at timestamptz(6) NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT email_provider_state_circuit_check CHECK (
    (circuit_state = 'CLOSED' AND open_until IS NULL)
    OR (circuit_state = 'OPEN' AND open_until IS NOT NULL)
    OR circuit_state = 'HALF_OPEN'
  )
);

INSERT INTO public.email_provider_state (provider) VALUES ('BREVO'), ('RESEND');

CREATE INDEX email_deliveries_status_created_idx ON public.email_deliveries (status, created_at, id);
CREATE INDEX email_deliveries_reconciliation_idx ON public.email_deliveries (status, reconciliation_at)
  WHERE status = 'INDETERMINATE';
CREATE INDEX email_delivery_attempts_status_created_idx ON public.email_delivery_attempts (status, created_at);
CREATE INDEX email_delivery_attempts_provider_message_idx ON public.email_delivery_attempts (provider, external_message_id)
  WHERE external_message_id IS NOT NULL;
CREATE INDEX email_quota_reservations_window_idx ON public.email_quota_reservations (provider, created_at, status)
  WHERE status <> 'RELEASED';

REVOKE ALL ON TABLE public.email_deliveries, public.email_delivery_attempts,
  public.email_quota_reservations, public.email_provider_state FROM PUBLIC, website_web, website_worker;
REVOKE ALL ON TYPE public.email_provider, public.email_delivery_status,
  public.email_attempt_status, public.email_quota_reservation_status,
  public.email_circuit_state FROM PUBLIC, website_web, website_worker;

GRANT SELECT (id, name, whatsapp, email, subject, message, source, service, created_at)
  ON TABLE public.contact_requests TO website_worker;
GRANT USAGE ON TYPE public.email_provider, public.email_delivery_status,
  public.email_attempt_status, public.email_quota_reservation_status,
  public.email_circuit_state TO website_worker;
