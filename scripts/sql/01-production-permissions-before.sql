-- Execute conectado ao banco golden_website, como administrador autorizado.
-- Este arquivo apenas consulta o estado atual.

SELECT current_database() AS database_name, current_user AS executing_role;

SELECT
  datname AS database_name,
  pg_get_userbyid(datdba) AS database_owner,
  datacl AS database_acl
FROM pg_database
WHERE datname = 'golden_website';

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
  nspname AS schema_name,
  pg_get_userbyid(nspowner) AS schema_owner,
  nspacl AS schema_acl
FROM pg_namespace
WHERE nspname = 'public';

SELECT
  c.relname AS object_name,
  c.relkind AS object_kind,
  pg_get_userbyid(c.relowner) AS object_owner,
  c.relacl AS object_acl
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind IN ('r', 'p', 'S')
ORDER BY c.relname;

SELECT
  d.defaclrole::regrole AS grantor,
  COALESCE(n.nspname, '(all schemas)') AS schema_name,
  d.defaclobjtype AS object_type,
  d.defaclacl AS default_acl
FROM pg_default_acl AS d
LEFT JOIN pg_namespace AS n ON n.oid = d.defaclnamespace
WHERE d.defaclnamespace = 0
   OR n.nspname = 'public'
ORDER BY grantor, schema_name, object_type;

SELECT
  member.rolname AS member_role,
  granted.rolname AS granted_role,
  membership.admin_option
FROM pg_auth_members AS membership
JOIN pg_roles AS member ON member.oid = membership.member
JOIN pg_roles AS granted ON granted.oid = membership.roleid
WHERE member.rolname IN ('website_migrator', 'website_web', 'website_worker')
   OR granted.rolname IN ('website_migrator', 'website_web', 'website_worker')
ORDER BY member_role, granted_role;
