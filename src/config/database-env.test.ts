import assert from "node:assert/strict";
import test from "node:test";
import {
  readMigrationDatabaseEnvironment,
  readWebDatabaseEnvironment
} from "./database-env";
import { getLocalTestDatabaseUrl } from "./test-database-env";

const webUrl = "postgresql://website_web:local-only@127.0.0.1:55432/golden_website_local";
const migrationUrl = "postgresql://website_migrator:local-only@127.0.0.1:55432/golden_website_local";
const shadowUrl = "postgresql://website_migrator:local-only@127.0.0.1:55432/golden_website_shadow";
const stagingWebUrl = "postgresql://website_web_staging:local-only@127.0.0.1:55432/golden_website_staging";
const stagingMigrationUrl = "postgresql://website_migrator_staging:local-only@127.0.0.1:55432/golden_website_staging";

test("web configuration requires only its own PostgreSQL URL", () => {
  assert.deepEqual(readWebDatabaseEnvironment({ DATABASE_URL: webUrl }), {
    DATABASE_URL: webUrl
  });
});

test("migration configuration does not require web or worker credentials", () => {
  assert.deepEqual(readMigrationDatabaseEnvironment({
    MIGRATION_DATABASE_URL: migrationUrl
  }), {
    MIGRATION_DATABASE_URL: migrationUrl
  });
});

test("staging URLs require their independent staging role and database", () => {
  assert.deepEqual(readWebDatabaseEnvironment({ DATABASE_URL: stagingWebUrl }), {
    DATABASE_URL: stagingWebUrl
  });
  assert.deepEqual(readMigrationDatabaseEnvironment({
    MIGRATION_DATABASE_URL: stagingMigrationUrl
  }), {
    MIGRATION_DATABASE_URL: stagingMigrationUrl
  });
  assert.throws(() => readWebDatabaseEnvironment({
    DATABASE_URL: "postgresql://website_web_staging:local-only@127.0.0.1:55432/golden_website"
  }), /DATABASE_URL/);
  assert.throws(() => readWebDatabaseEnvironment({
    DATABASE_URL: "postgresql://website_web:local-only@127.0.0.1:55432/golden_website_staging"
  }), /DATABASE_URL/);
});

test("production roles reject unrelated databases and local databases on remote hosts", () => {
  assert.deepEqual(readWebDatabaseEnvironment({
    DATABASE_URL: "postgresql://website_web:local-only@db.internal:5432/golden_website"
  }), {
    DATABASE_URL: "postgresql://website_web:local-only@db.internal:5432/golden_website"
  });
  for (const unsafe of [
    "postgresql://website_web:local-only@db.internal:5432/golden_fiscal",
    "postgresql://website_web:local-only@db.internal:5432/golden_website_local",
    "postgresql://website_web:local-only@db.internal:5432/golden_website_test"
  ]) {
    assert.throws(() => readWebDatabaseEnvironment({ DATABASE_URL: unsafe }), /DATABASE_URL/);
  }
  assert.throws(() => readMigrationDatabaseEnvironment({
    MIGRATION_DATABASE_URL: "postgresql://website_migrator:local-only@db.internal:5432/golden_website_shadow"
  }), /MIGRATION_DATABASE_URL/);
});

test("each process rejects connection URLs assigned to a different database role", () => {
  assert.throws(
    () => readWebDatabaseEnvironment({ DATABASE_URL: migrationUrl }),
    /DATABASE_URL/
  );
  assert.throws(
    () => readMigrationDatabaseEnvironment({ MIGRATION_DATABASE_URL: webUrl }),
    /MIGRATION_DATABASE_URL/
  );
});

test("development migrations require a different shadow database", () => {
  assert.throws(
    () => readMigrationDatabaseEnvironment({ MIGRATION_DATABASE_URL: migrationUrl }, true),
    /SHADOW_DATABASE_URL/
  );
  assert.throws(
    () => readMigrationDatabaseEnvironment({
      MIGRATION_DATABASE_URL: migrationUrl,
      SHADOW_DATABASE_URL: migrationUrl
    }, true),
    /banco local de desenvolvimento separado/
  );
  assert.deepEqual(readMigrationDatabaseEnvironment({
    MIGRATION_DATABASE_URL: migrationUrl,
    SHADOW_DATABASE_URL: shadowUrl
  }, true), {
    MIGRATION_DATABASE_URL: migrationUrl,
    SHADOW_DATABASE_URL: shadowUrl
  });
});

test("configuration errors identify variable names without echoing secrets", () => {
  assert.throws(
    () => readWebDatabaseEnvironment({ DATABASE_URL: "postgresql://sensitive:do-not-log@host/" }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /DATABASE_URL/);
      assert.doesNotMatch(error.message, /sensitive|do-not-log/);
      return true;
    }
  );
});

test("integration test database URLs are restricted to loopback and the synthetic local database", () => {
  assert.equal(getLocalTestDatabaseUrl("TEST_DATABASE_ADMIN_URL", {
    TEST_DATABASE_ADMIN_URL: "postgresql://golden_test_admin:local@127.0.0.1:55432/golden_website_local"
  }), "postgresql://golden_test_admin:local@127.0.0.1:55432/golden_website_local");
  for (const unsafe of [
    "postgresql://golden_test_admin:secret@production-db.example/golden_website_local",
    "postgresql://golden_test_admin:secret@127.0.0.1:5432/golden_website",
    "postgresql://website_web:secret@127.0.0.1:5432/golden_website_local"
  ]) {
    assert.throws(() => getLocalTestDatabaseUrl("TEST_DATABASE_ADMIN_URL", {
      TEST_DATABASE_ADMIN_URL: unsafe
    }), /TEST_DATABASE_ADMIN_URL/);
  }
});
