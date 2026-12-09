import "dotenv/config";
import { defineConfig } from "prisma/config";
import { readMigrationDatabaseEnvironment } from "./src/config/database-env";

const args = process.argv.slice(2);
const isDatabaseCommand = args.some((argument) => argument === "migrate" || argument === "db");
const isMigrateDev = args.includes("migrate") && args.includes("dev");
const hasMigrationUrl = Boolean(process.env.MIGRATION_DATABASE_URL?.trim());

const migrationEnvironment = hasMigrationUrl
  ? readMigrationDatabaseEnvironment(process.env, isMigrateDev)
  : undefined;

if (isDatabaseCommand && !migrationEnvironment) {
  throw new Error("MIGRATION_DATABASE_URL é obrigatória para comandos de banco do Prisma.");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations"
  },
  datasource: {
    // Client generation and application builds do not connect to a database.
    url: migrationEnvironment?.MIGRATION_DATABASE_URL ??
      "postgresql://prisma:prisma@127.0.0.1:5432/generate_only",
    ...(migrationEnvironment?.SHADOW_DATABASE_URL
      ? { shadowDatabaseUrl: migrationEnvironment.SHADOW_DATABASE_URL }
      : {})
  }
});
