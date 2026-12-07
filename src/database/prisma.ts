import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { readWebDatabaseEnvironment } from "../config/database-env";

const globalForPrisma = globalThis as typeof globalThis & {
  goldenPrisma?: PrismaClient;
};

export function getPrismaClient() {
  if (globalForPrisma.goldenPrisma) return globalForPrisma.goldenPrisma;

  const { DATABASE_URL } = readWebDatabaseEnvironment();
  const adapter = new PrismaPg({ connectionString: DATABASE_URL });
  globalForPrisma.goldenPrisma = new PrismaClient({ adapter });
  return globalForPrisma.goldenPrisma;
}
