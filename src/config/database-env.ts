import { z } from "zod";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const LOCAL_DATABASES = new Set(["golden_website_local", "golden_website_test", "golden_website_shadow"]);

export function postgresUrlSchema(expectedRole: string) {
  return z.string().url().refine((value) => {
    try {
      const url = new URL(value);
      const role = decodeURIComponent(url.username);
      const database = decodeURIComponent(url.pathname.slice(1));
      const stagingRole = `${expectedRole}_staging`;
      const correctProductionTarget = role === expectedRole && (
        database === "golden_website" ||
        (LOCAL_HOSTS.has(url.hostname) && LOCAL_DATABASES.has(database))
      );
      const correctStagingTarget = role === stagingRole && database === "golden_website_staging";
      return (
        (url.protocol === "postgres:" || url.protocol === "postgresql:") &&
        Boolean(url.hostname) &&
        (correctProductionTarget || correctStagingTarget) &&
        Boolean(url.password) &&
        database.length > 0
      );
    } catch {
      return false;
    }
  }, `expected a PostgreSQL URL for role ${expectedRole} on golden_website or a loopback-only local database, or ${expectedRole}_staging on golden_website_staging`);
}

const webDatabaseEnvironmentSchema = z.object({
  DATABASE_URL: postgresUrlSchema("website_web")
});

const migrationDatabaseEnvironmentSchema = z.object({
  MIGRATION_DATABASE_URL: postgresUrlSchema("website_migrator"),
  SHADOW_DATABASE_URL: postgresUrlSchema("website_migrator").optional()
});

type Environment = Record<string, string | undefined>;

function invalidVariables(error: z.ZodError) {
  return [...new Set(error.issues.map((issue) => String(issue.path[0] ?? "database URL")))];
}

export function readWebDatabaseEnvironment(environment: Environment = process.env) {
  const result = webDatabaseEnvironmentSchema.safeParse(environment);
  if (!result.success) {
    throw new Error(
      `Configuração de banco inválida para o Next.js: ${invalidVariables(result.error).join(", ")}. Informe uma URL PostgreSQL válida.`
    );
  }

  return result.data;
}

export function readMigrationDatabaseEnvironment(
  environment: Environment = process.env,
  requireShadowDatabase = false
) {
  const result = migrationDatabaseEnvironmentSchema.safeParse(environment);
  if (!result.success) {
    throw new Error(
      `Configuração de banco inválida para migrations: ${invalidVariables(result.error).join(", ")}. Informe uma URL PostgreSQL válida.`
    );
  }

  const { MIGRATION_DATABASE_URL, SHADOW_DATABASE_URL } = result.data;
  if (requireShadowDatabase && !SHADOW_DATABASE_URL) {
    throw new Error("SHADOW_DATABASE_URL é obrigatória somente para prisma migrate dev.");
  }

  if (SHADOW_DATABASE_URL && refersToSameDatabase(MIGRATION_DATABASE_URL, SHADOW_DATABASE_URL)) {
    throw new Error("SHADOW_DATABASE_URL deve apontar para um banco local de desenvolvimento separado.");
  }

  return result.data;
}

function refersToSameDatabase(first: string, second: string) {
  const firstUrl = new URL(first);
  const secondUrl = new URL(second);
  const port = (url: URL) => url.port || "5432";

  return (
    firstUrl.hostname.toLowerCase() === secondUrl.hostname.toLowerCase() &&
    port(firstUrl) === port(secondUrl) &&
    firstUrl.pathname === secondUrl.pathname
  );
}
