import "server-only";
import { createPrismaClient } from "./prisma-client";
import { readWebDatabaseEnvironment } from "../config/database-env";

const globalForPrisma = globalThis as typeof globalThis & {
  goldenPrisma?: ReturnType<typeof createPrismaClient>;
};

export function getPrismaClient() {
  if (globalForPrisma.goldenPrisma) return globalForPrisma.goldenPrisma;

  const { DATABASE_URL } = readWebDatabaseEnvironment();
  globalForPrisma.goldenPrisma = createPrismaClient(DATABASE_URL);
  return globalForPrisma.goldenPrisma;
}
