ALTER TABLE public.contact_rate_limit_buckets
  DROP CONSTRAINT contact_rate_limit_buckets_hit_count_check,
  ADD CONSTRAINT contact_rate_limit_buckets_hit_count_check
    CHECK (hit_count BETWEEN 1 AND 601);
