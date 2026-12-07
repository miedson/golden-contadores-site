import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const workerPoolOptions = {
  max: 5,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 10_000,
  statement_timeout: 15_000,
  query_timeout: 20_000
} as const;

export function createPrismaClient(connectionString: string) {
  const adapter = new PrismaPg({
    connectionString,
    ...workerPoolOptions
  });

  return new PrismaClient({ adapter });
}
