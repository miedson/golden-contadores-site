-- Execute como administrador do cluster PostgreSQL. Este arquivo apenas consulta.
-- Qualquer correção em bancos de outros projetos exige revisão com seus responsáveis.
-- Execute a auditoria de schema/objetos abaixo também em cada outro banco em que
-- website_migrator ou website_web tenha CONNECT efetivo. PostgreSQL não tem DENY:
-- privilégios recebidos de PUBLIC continuam valendo mesmo com REVOKE direto da role.

SELECT
  database.datname AS database_name,
  role_name,
  has_database_privilege(role_name, database.datname, 'CONNECT') AS effective_connect
FROM pg_database AS database
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
ORDER BY database_name, role_name;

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
  membership.admin_option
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
  has_table_privilege(role_name, c.oid, 'SELECT') AS can_select,
  has_table_privilege(role_name, c.oid, 'INSERT') AS can_insert,
  has_table_privilege(role_name, c.oid, 'UPDATE') AS can_update,
  has_table_privilege(role_name, c.oid, 'DELETE') AS can_delete,
  has_table_privilege(role_name, c.oid, 'TRUNCATE') AS can_truncate,
  has_table_privilege(role_name, c.oid, 'REFERENCES') AS can_reference,
  has_table_privilege(role_name, c.oid, 'TRIGGER') AS can_trigger
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
WHERE n.nspname <> 'information_schema'
  AND n.nspname NOT LIKE 'pg_%'
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
ORDER BY role_name, schema_name, object_name;

SELECT
  role_name,
  n.nspname AS schema_name,
  c.relname AS sequence_name,
  has_sequence_privilege(role_name, c.oid, 'USAGE') AS can_use,
  has_sequence_privilege(role_name, c.oid, 'SELECT') AS can_select,
  has_sequence_privilege(role_name, c.oid, 'UPDATE') AS can_update
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN unnest(ARRAY['website_migrator', 'website_web', 'website_worker']) AS role_name
WHERE c.relkind = 'S'
  AND n.nspname <> 'information_schema'
  AND n.nspname NOT LIKE 'pg_%'
ORDER BY role_name, schema_name, sequence_name;
