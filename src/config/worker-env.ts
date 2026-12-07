import { z } from "zod";

const postgresWorkerUrl = z.string().url().refine((value) => {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "postgres:" || url.protocol === "postgresql:") &&
      Boolean(url.hostname) &&
      decodeURIComponent(url.username) === "website_worker" &&
      Boolean(url.password) &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}, "expected a PostgreSQL URL for role website_worker");

const workerEnvironmentSchema = z.object({
  WORKER_DATABASE_URL: postgresWorkerUrl,
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(3),
  WORKER_POLL_INTERVAL_MS: z.coerce.number().int().min(100).max(300_000).default(30_000),
  WORKER_LEASE_DURATION_MS: z.coerce.number().int().min(1_000).max(900_000).default(120_000),
  WORKER_LEASE_RENEW_INTERVAL_MS: z.coerce.number().int().min(100).max(300_000).default(30_000),
  WORKER_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(100).default(5),
  WORKER_RETRY_BASE_DELAY_MS: z.coerce.number().int().min(100).max(900_000).default(15_000),
  WORKER_RETRY_MAX_DELAY_MS: z.coerce.number().int().min(100).max(900_000).default(900_000),
  WORKER_SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(300_000).default(30_000)
}).superRefine((config, context) => {
  if (config.WORKER_LEASE_RENEW_INTERVAL_MS * 3 > config.WORKER_LEASE_DURATION_MS) {
    context.addIssue({
      code: "custom",
      path: ["WORKER_LEASE_RENEW_INTERVAL_MS"],
      message: "lease renewal must be at least three times faster than lease expiry"
    });
  }

  if (config.WORKER_RETRY_MAX_DELAY_MS < config.WORKER_RETRY_BASE_DELAY_MS) {
    context.addIssue({
      code: "custom",
      path: ["WORKER_RETRY_MAX_DELAY_MS"],
      message: "retry maximum must be greater than or equal to retry base"
    });
  }
});

type Environment = Record<string, string | undefined>;

const workerEnvironmentKeys = [
  "WORKER_DATABASE_URL",
  "WORKER_CONCURRENCY",
  "WORKER_POLL_INTERVAL_MS",
  "WORKER_LEASE_DURATION_MS",
  "WORKER_LEASE_RENEW_INTERVAL_MS",
  "WORKER_MAX_ATTEMPTS",
  "WORKER_RETRY_BASE_DELAY_MS",
  "WORKER_RETRY_MAX_DELAY_MS",
  "WORKER_SHUTDOWN_TIMEOUT_MS"
] as const;

export function readWorkerEnvironment(environment: Environment = process.env) {
  const input = Object.fromEntries(workerEnvironmentKeys.map((key) => [key, environment[key]]));
  const result = workerEnvironmentSchema.safeParse(input);

  if (!result.success) {
    const invalidVariables = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida para o worker: ${invalidVariables.join(", ")}.`);
  }

  return result.data;
}

export type WorkerEnvironment = ReturnType<typeof readWorkerEnvironment>;
