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
  AND c.relname IN ('contact_requests', '_prisma_migrations')
ORDER BY c.relname;

SELECT
  grantee,
  table_name,
  column_name,
  privilege_type,
  is_grantable
FROM information_schema.column_privileges
WHERE table_schema = 'public'
  AND table_name = 'contact_requests'
  AND grantee IN ('PUBLIC', 'website_web', 'website_worker')
ORDER BY grantee, column_name, privilege_type;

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
