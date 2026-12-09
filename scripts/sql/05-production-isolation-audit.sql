-- Execute como administrador do cluster PostgreSQL. Este arquivo apenas consulta.
-- Qualquer correção em bancos de outros projetos exige revisão com seus responsáveis.
-- Execute a auditoria de schema/objetos abaixo também em cada outro banco em que
-- website_migrator ou website_web tenha CONNECT efetivo. PostgreSQL não tem DENY:
-- privilégios recebidos de PUBLIC continuam valendo mesmo com REVOKE direto da role.

SELECT
  database.datname AS database_name,
  database_owner.rolname AS database_owner,
  role_name,
  has_database_privilege(role_name, database.datname, 'CONNECT') AS effective_connect
FROM pg_database AS database
JOIN pg_roles AS database_owner ON database_owner.oid = database.datdba
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
ORDER BY database_name, role_name;

SELECT
  role_name,
  role_record.rolsuper AS superuser,
  role_record.rolcreatedb AS create_database,
  role_record.rolcreaterole AS create_role,
  role_record.rolreplication AS replication,
  role_record.rolbypassrls AS bypass_rls,
  role_record.rolinherit AS inherit,
  role_record.rolconfig AS role_configuration
FROM unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
LEFT JOIN pg_roles AS role_record ON role_record.rolname = role_name
ORDER BY role_name;

SELECT
  database.datname AS database_name,
  COALESCE(grantee.rolname, 'PUBLIC') AS granted_to,
  acl.privilege_type,
  acl.is_grantable
FROM pg_database AS database
CROSS JOIN LATERAL aclexplode(
  COALESCE(database.datacl, acldefault('d', database.datdba))
) AS acl
LEFT JOIN pg_roles AS grantee ON grantee.oid = acl.grantee
WHERE acl.grantee = 0
   OR grantee.rolname IN ('website_migrator', 'website_web', 'website_worker')
ORDER BY database_name, granted_to, acl.privilege_type;

SELECT
  member.rolname AS member_role,
  granted.rolname AS granted_role,
  membership.admin_option,
  COALESCE(to_jsonb(membership)->>'inherit_option', 'not_supported_by_server') AS inherit_option,
  COALESCE(to_jsonb(membership)->>'set_option', 'not_supported_by_server') AS set_option
FROM pg_auth_members AS membership
JOIN pg_roles AS member ON member.oid = membership.member
JOIN pg_roles AS granted ON granted.oid = membership.roleid
WHERE member.rolname IN ('website_migrator', 'website_web', 'website_worker')
   OR granted.rolname IN ('website_migrator', 'website_web', 'website_worker')
ORDER BY member_role, granted_role;

-- Consultas seguintes inspecionam o banco ao qual esta sessão está conectada.
-- Reexecute-as como administrador em cada banco com CONNECT efetivo para uma
-- auditoria de acesso por schema, tabelas e sequences herdado de PUBLIC/roles.
SELECT
  role_name,
  n.nspname AS schema_name,
  has_schema_privilege(role_name, n.oid, 'USAGE') AS schema_usage,
  has_schema_privilege(role_name, n.oid, 'CREATE') AS schema_create
FROM pg_namespace AS n
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
WHERE n.nspname <> 'information_schema'
  AND n.nspname NOT LIKE 'pg_%'
ORDER BY role_name, schema_name;

SELECT
  role_name,
  n.nspname AS schema_name,
  c.relname AS object_name,
  c.relkind AS object_kind,
  owner.rolname AS object_owner,
  has_table_privilege(role_name, c.oid, 'SELECT') AS can_select,
  has_table_privilege(role_name, c.oid, 'INSERT') AS can_insert,
  has_table_privilege(role_name, c.oid, 'UPDATE') AS can_update,
  has_table_privilege(role_name, c.oid, 'DELETE') AS can_delete,
  has_table_privilege(role_name, c.oid, 'TRUNCATE') AS can_truncate,
  has_table_privilege(role_name, c.oid, 'REFERENCES') AS can_reference,
  has_table_privilege(role_name, c.oid, 'TRIGGER') AS can_trigger
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_roles AS owner ON owner.oid = c.relowner
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
WHERE n.nspname <> 'information_schema'
  AND n.nspname NOT LIKE 'pg_%'
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
ORDER BY role_name, schema_name, object_name;

SELECT
  role_name,
  n.nspname AS schema_name,
  c.relname AS sequence_name,
  owner.rolname AS sequence_owner,
  has_sequence_privilege(role_name, c.oid, 'USAGE') AS can_use,
  has_sequence_privilege(role_name, c.oid, 'SELECT') AS can_select,
  has_sequence_privilege(role_name, c.oid, 'UPDATE') AS can_update
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_roles AS owner ON owner.oid = c.relowner
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
WHERE c.relkind = 'S'
  AND n.nspname <> 'information_schema'
  AND n.nspname NOT LIKE 'pg_%'
ORDER BY role_name, schema_name, sequence_name;

SELECT
  COALESCE(namespace_record.nspname, '<all schemas>') AS schema_name,
  owner.rolname AS default_privilege_owner,
  defaults.defaclobjtype AS object_type,
  COALESCE(grantee.rolname, 'PUBLIC') AS granted_to,
  acl.privilege_type,
  acl.is_grantable
FROM pg_default_acl AS defaults
LEFT JOIN pg_namespace AS namespace_record ON namespace_record.oid = defaults.defaclnamespace
JOIN pg_roles AS owner ON owner.oid = defaults.defaclrole
CROSS JOIN LATERAL aclexplode(defaults.defaclacl) AS acl
LEFT JOIN pg_roles AS grantee ON grantee.oid = acl.grantee
WHERE acl.grantee = 0
   OR grantee.rolname IN ('website_migrator', 'website_web', 'website_worker')
ORDER BY schema_name, default_privilege_owner, object_type, granted_to, acl.privilege_type;

SELECT
  namespace_record.nspname AS schema_name,
  fn.proname AS function_name,
  pg_get_function_identity_arguments(fn.oid) AS identity_arguments,
  owner.rolname AS function_owner,
  fn.prosecdef AS security_definer,
  fn.proconfig AS function_configuration,
  role_name,
  has_function_privilege(role_name, fn.oid, 'EXECUTE') AS effective_execute
FROM pg_proc AS fn
JOIN pg_namespace AS namespace_record ON namespace_record.oid = fn.pronamespace
JOIN pg_roles AS owner ON owner.oid = fn.proowner
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
WHERE namespace_record.nspname <> 'information_schema'
  AND namespace_record.nspname NOT LIKE 'pg_%'
ORDER BY schema_name, function_name, identity_arguments, role_name;
