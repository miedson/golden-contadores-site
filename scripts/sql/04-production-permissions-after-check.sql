-- Execute conectado ao banco golden_website como administrador autorizado.

SELECT
  role_name,
  has_database_privilege(role_name, current_database(), 'CONNECT') AS can_connect,
  has_database_privilege(role_name, current_database(), 'CREATE') AS database_create_schema,
  has_database_privilege(role_name, current_database(), 'TEMP') AS can_create_temp
FROM unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
ORDER BY role_name;

SELECT
  rolname,
  rolsuper,
  rolcreatedb,
  rolcreaterole,
  rolreplication,
  rolbypassrls,
  rolinherit
FROM pg_roles
WHERE rolname IN ('website_migrator', 'website_web', 'website_worker')
ORDER BY rolname;

SELECT
  role_name,
  has_schema_privilege(role_name, 'public', 'USAGE') AS schema_usage,
  has_schema_privilege(role_name, 'public', 'CREATE') AS schema_create
FROM unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
ORDER BY role_name;

SELECT
  nspname AS schema_name,
  pg_get_userbyid(nspowner) AS schema_owner,
  nspacl AS schema_acl
FROM pg_namespace
WHERE nspname = 'public';

SELECT
  c.relname AS object_name,
  pg_get_userbyid(c.relowner) AS object_owner,
  c.relacl AS object_acl
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('contact_requests', 'jobs', 'contact_request_submissions', 'contact_rate_limit_buckets',
                    'email_deliveries', 'email_delivery_attempts', 'email_quota_reservations',
                    'email_provider_state', 'google_reviews_snapshots', 'google_reviews_schedules',
                    '_prisma_migrations')
ORDER BY c.relname;

SELECT
  role_name,
  has_table_privilege(role_name, 'public.google_reviews_snapshots', 'SELECT') AS snapshot_table_select,
  has_table_privilege(role_name, 'public.google_reviews_snapshots', 'INSERT') AS snapshot_table_insert,
  has_table_privilege(role_name, 'public.google_reviews_snapshots', 'UPDATE') AS snapshot_table_update,
  has_table_privilege(role_name, 'public.google_reviews_snapshots', 'DELETE') AS snapshot_table_delete,
  has_column_privilege(role_name, 'public.google_reviews_snapshots', 'snapshot', 'SELECT') AS snapshot_content_select,
  has_column_privilege(role_name, 'public.google_reviews_snapshots', 'snapshot', 'UPDATE') AS snapshot_content_update,
  has_table_privilege(role_name, 'public.google_reviews_schedules', 'SELECT') AS schedule_table_select,
  has_table_privilege(role_name, 'public.google_reviews_schedules', 'INSERT') AS schedule_table_insert,
  has_table_privilege(role_name, 'public.google_reviews_schedules', 'UPDATE') AS schedule_table_update,
  has_table_privilege(role_name, 'public.google_reviews_schedules', 'DELETE') AS schedule_table_delete,
  has_column_privilege(role_name, 'public.jobs', 'job_type', 'INSERT') AS jobs_job_type_column_insert
FROM unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
ORDER BY role_name;

SELECT
  grantee,
  table_name,
  column_name,
  privilege_type,
  is_grantable
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name IN ('contact_requests', 'jobs', 'contact_request_submissions', 'contact_rate_limit_buckets',
                     'email_deliveries', 'email_delivery_attempts', 'email_quota_reservations',
                     'email_provider_state', 'google_reviews_snapshots', 'google_reviews_schedules')
  AND grantee IN ('PUBLIC', 'website_web', 'website_worker')
ORDER BY grantee, column_name, privilege_type;

SELECT
  role_name,
  has_table_privilege(role_name, 'public.jobs', 'SELECT') AS jobs_select,
  has_table_privilege(role_name, 'public.jobs', 'INSERT') AS jobs_insert,
  has_table_privilege(role_name, 'public.jobs', 'UPDATE') AS jobs_update,
  has_table_privilege(role_name, 'public.jobs', 'DELETE') AS jobs_delete,
  has_table_privilege(role_name, 'public.contact_request_submissions', 'SELECT') AS submission_table_select,
  has_table_privilege(role_name, 'public.contact_request_submissions', 'DELETE') AS submission_table_delete,
  has_table_privilege(role_name, 'public.contact_rate_limit_buckets', 'SELECT') AS rate_limit_select,
  has_table_privilege(role_name, 'public.contact_rate_limit_buckets', 'DELETE') AS rate_limit_delete,
  has_table_privilege(role_name, 'public.contact_requests', 'SELECT') AS contacts_select
FROM unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
ORDER BY role_name;

SELECT
  role_name,
  has_column_privilege(role_name, 'public.jobs', 'id', 'SELECT') AS can_read_id,
  has_column_privilege(role_name, 'public.jobs', 'payload', 'SELECT') AS can_read_payload,
  has_column_privilege(role_name, 'public.jobs', 'status', 'UPDATE') AS can_update_status,
  has_column_privilege(role_name, 'public.jobs', 'attempts', 'UPDATE') AS can_update_attempts,
  has_column_privilege(role_name, 'public.jobs', 'locked_until', 'UPDATE') AS can_update_lease,
  has_column_privilege(role_name, 'public.jobs', 'idempotency_key', 'UPDATE') AS can_update_idempotency,
  has_column_privilege(role_name, 'public.contact_request_submissions', 'fingerprint', 'SELECT') AS can_read_submission_fingerprint,
  has_column_privilege(role_name, 'public.contact_request_submissions', 'expires_at', 'SELECT') AS can_read_submission_expiry,
  has_column_privilege(role_name, 'public.contact_request_submissions', 'contact_request_id', 'SELECT') AS can_read_submission_contact_id,
  has_column_privilege(role_name, 'public.contact_request_submissions', 'status', 'UPDATE') AS can_update_submission_status,
  has_column_privilege(role_name, 'public.contact_rate_limit_buckets', 'hit_count', 'UPDATE') AS can_update_rate_limit,
  has_column_privilege(role_name, 'public.contact_requests', 'name', 'SELECT') AS can_read_contact_name,
  has_column_privilege(role_name, 'public.email_deliveries', 'status', 'SELECT') AS can_read_delivery_state,
  has_column_privilege(role_name, 'public.email_deliveries', 'status', 'UPDATE') AS can_update_delivery_state,
  has_column_privilege(role_name, 'public.email_delivery_attempts', 'status', 'SELECT') AS can_read_delivery_attempts,
  has_column_privilege(role_name, 'public.email_delivery_attempts', 'payload_fingerprint', 'SELECT') AS can_read_payload_fingerprint,
  has_column_privilege(role_name, 'public.email_delivery_attempts', 'payload_fingerprint', 'INSERT') AS can_insert_payload_fingerprint,
  has_column_privilege(role_name, 'public.email_delivery_attempts', 'replay_count', 'UPDATE') AS can_update_idempotent_replay_count,
  has_column_privilege(role_name, 'public.email_quota_reservations', 'status', 'UPDATE') AS can_update_quota,
  has_column_privilege(role_name, 'public.email_provider_state', 'circuit_state', 'UPDATE') AS can_update_provider_state
FROM unnest(ARRAY['website_web', 'website_worker']) AS role_name
ORDER BY role_name;

SELECT
  grantee,
  table_name,
  privilege_type,
  is_grantable
FROM information_schema.table_privileges
WHERE table_schema = 'public'
  AND table_name = '_prisma_migrations'
  AND grantee IN ('PUBLIC', 'website_web', 'website_worker')
ORDER BY grantee, privilege_type;

SELECT
  c.relname AS sequence_name,
  pg_get_userbyid(c.relowner) AS sequence_owner,
  c.relacl AS sequence_acl
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'S'
ORDER BY c.relname;
