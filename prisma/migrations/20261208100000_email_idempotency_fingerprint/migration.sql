ALTER TABLE public.email_delivery_attempts
  ADD COLUMN payload_fingerprint char(64) NOT NULL DEFAULT repeat('0', 64),
  ADD CONSTRAINT email_attempt_payload_fingerprint_valid
    CHECK (payload_fingerprint ~ '^[0-9a-f]{64}$');

ALTER TABLE public.email_delivery_attempts
  ALTER COLUMN payload_fingerprint DROP DEFAULT;
