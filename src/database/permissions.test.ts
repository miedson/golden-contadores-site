import "dotenv/config";
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { getPrismaClient } from "./prisma";

function requiredUrl(variable: string) {
  const value = process.env[variable];
  if (!value) throw new Error(`${variable} é necessária para os testes locais de permissões.`);
  return value;
}

const admin = new PrismaClient({
  adapter: new PrismaPg({ connectionString: requiredUrl("TEST_DATABASE_ADMIN_URL") })
});
const migrator = new PrismaClient({
  adapter: new PrismaPg({ connectionString: requiredUrl("TEST_MIGRATION_DATABASE_URL") })
});
const worker = new PrismaClient({
  adapter: new PrismaPg({ connectionString: requiredUrl("TEST_WORKER_DATABASE_URL") })
});
const web = getPrismaClient();
const probeTable = "__golden_permission_probe";
const probeRole = "__golden_permission_probe_role";

after(async () => {
  await admin.$executeRawUnsafe(`DROP TABLE IF EXISTS public.${probeTable}`);
  await admin.$executeRawUnsafe(`DROP ROLE IF EXISTS ${probeRole}`);
  await Promise.all([
    admin.$disconnect(),
    migrator.$disconnect(),
    worker.$disconnect(),
    web.$disconnect()
  ]);
});

test("migrator can deploy and own DDL, without database or role administration", async () => {
  const [identity] = await migrator.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
  assert.equal(identity.current_user, "website_migrator");

  await migrator.$executeRawUnsafe(`CREATE TABLE public.${probeTable} (id integer PRIMARY KEY)`);
  await migrator.$executeRawUnsafe(`DROP TABLE public.${probeTable}`);
  await assert.rejects(migrator.$executeRawUnsafe(`CREATE ROLE ${probeRole} NOLOGIN`));

  const [privileges] = await admin.$queryRaw<Array<{
    create_database: boolean;
    create_roles: boolean;
    superuser: boolean;
    bypass_rls: boolean;
  }>>`
    SELECT
      rolcreatedb AS create_database,
      rolcreaterole AS create_roles,
      rolsuper AS superuser,
      rolbypassrls AS bypass_rls
    FROM pg_roles
    WHERE rolname = 'website_migrator'
  `;
  assert.deepEqual(privileges, {
    create_database: false,
    create_roles: false,
    superuser: false,
    bypass_rls: false
  });
});

test("web can insert and read only the generated identifier", async () => {
  const [identity] = await web.$queryRaw<Array<{ current_user: string }>>`SELECT current_user`;
  assert.equal(identity.current_user, "website_web");

  await web.$queryRaw`SELECT id FROM public.contact_requests LIMIT 1`;
  await assert.rejects(web.$queryRaw`SELECT name FROM public.contact_requests LIMIT 1`);
  await assert.rejects(web.$executeRawUnsafe(`CREATE TABLE public.${probeTable} (id integer)`));
  await assert.rejects(web.$executeRaw`ALTER TABLE public.contact_requests ADD COLUMN permission_probe integer`);
  await assert.rejects(web.$executeRaw`DROP TABLE public.contact_requests`);
  await assert.rejects(web.$executeRaw`UPDATE public.contact_requests SET status = 'closed'`);
  await assert.rejects(web.$executeRaw`DELETE FROM public.contact_requests`);
  await assert.rejects(web.$queryRaw`SELECT * FROM public._prisma_migrations LIMIT 1`);
  await assert.rejects(web.$executeRawUnsafe(`CREATE ROLE ${probeRole} NOLOGIN`));

  const [capabilities] = await admin.$queryRaw<Array<{
    connect: boolean;
    schema_usage: boolean;
    schema_create: boolean;
    insert_name: boolean;
    select_id: boolean;
    select_name: boolean;
    insert_status: boolean;
    migration_table_read: boolean;
  }>>`
    SELECT
      has_database_privilege('website_web', current_database(), 'CONNECT') AS connect,
      has_schema_privilege('website_web', 'public', 'USAGE') AS schema_usage,
      has_schema_privilege('website_web', 'public', 'CREATE') AS schema_create,
      has_column_privilege('website_web', 'public.contact_requests', 'name', 'INSERT') AS insert_name,
      has_column_privilege('website_web', 'public.contact_requests', 'id', 'SELECT') AS select_id,
      has_column_privilege('website_web', 'public.contact_requests', 'name', 'SELECT') AS select_name,
      has_column_privilege('website_web', 'public.contact_requests', 'status', 'INSERT') AS insert_status,
      has_table_privilege('website_web', 'public._prisma_migrations', 'SELECT') AS migration_table_read
  `;
  assert.deepEqual(capabilities, {
    connect: true,
    schema_usage: true,
    schema_create: false,
    insert_name: true,
    select_id: true,
    select_name: false,
    insert_status: false,
    migration_table_read: false
  });
});

test("worker cannot connect to the business database or access its tables", async () => {
  await assert.rejects(worker.$queryRaw`SELECT current_user`);

  const [capabilities] = await admin.$queryRaw<Array<{
    connect: boolean;
    schema_usage: boolean;
    contact_select: boolean;
    contact_insert: boolean;
    migration_select: boolean;
  }>>`
    SELECT
      has_database_privilege('website_worker', current_database(), 'CONNECT') AS connect,
      has_schema_privilege('website_worker', 'public', 'USAGE') AS schema_usage,
      has_table_privilege('website_worker', 'public.contact_requests', 'SELECT') AS contact_select,
      has_table_privilege('website_worker', 'public.contact_requests', 'INSERT') AS contact_insert,
      has_table_privilege('website_worker', 'public._prisma_migrations', 'SELECT') AS migration_select
  `;
  assert.deepEqual(capabilities, {
    connect: false,
    schema_usage: false,
    contact_select: false,
    contact_insert: false,
    migration_select: false
  });
});
