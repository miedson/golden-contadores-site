-- Keep snapshots created under the prior 30-day policy while shortening only
-- their presentation expiry before enforcing the new maximum.
UPDATE public.google_reviews_snapshots
SET expires_at = fetched_at + INTERVAL '29 days'
WHERE expires_at > fetched_at + INTERVAL '29 days';

ALTER TABLE public.google_reviews_snapshots
  ADD CONSTRAINT google_reviews_snapshots_maximum_ttl
  CHECK (expires_at <= fetched_at + INTERVAL '29 days');
