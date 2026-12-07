import { z } from "zod";

function postgresUrlSchema(expectedRole: string) {
  return z.string().url().refine((value) => {
    try {
      const url = new URL(value);
      return (
        (url.protocol === "postgres:" || url.protocol === "postgresql:") &&
        Boolean(url.hostname) &&
        decodeURIComponent(url.username) === expectedRole &&
        Boolean(url.password) &&
        url.pathname.length > 1
      );
    } catch {
      return false;
    }
  }, `expected a PostgreSQL URL for role ${expectedRole}`);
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
