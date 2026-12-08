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

const workerEnvironmentSchema = z.object({ WORKER_DATABASE_URL: postgresWorkerUrl });

const workerSettingsSchema = z.object({
  WORKER_CONCURRENCY: z.number().int().min(1).max(16),
  WORKER_POLL_INTERVAL_MS: z.number().int().min(100).max(300_000),
  WORKER_LEASE_DURATION_MS: z.number().int().min(1_000).max(900_000),
  WORKER_LEASE_RENEW_INTERVAL_MS: z.number().int().min(100).max(300_000),
  WORKER_MAX_ATTEMPTS: z.number().int().min(1).max(100),
  WORKER_RETRY_BASE_DELAY_MS: z.number().int().min(100).max(900_000),
  WORKER_RETRY_MAX_DELAY_MS: z.number().int().min(100).max(900_000),
  WORKER_SHUTDOWN_TIMEOUT_MS: z.number().int().min(1_000).max(300_000)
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

export const DEFAULT_WORKER_SETTINGS = Object.freeze({
  WORKER_CONCURRENCY: 3,
  WORKER_POLL_INTERVAL_MS: 30_000,
  WORKER_LEASE_DURATION_MS: 120_000,
  WORKER_LEASE_RENEW_INTERVAL_MS: 30_000,
  WORKER_MAX_ATTEMPTS: 5,
  WORKER_RETRY_BASE_DELAY_MS: 15_000,
  WORKER_RETRY_MAX_DELAY_MS: 900_000,
  WORKER_SHUTDOWN_TIMEOUT_MS: 30_000
});

export type WorkerSettings = z.infer<typeof workerSettingsSchema>;

type Environment = Record<string, string | undefined>;

export function readWorkerEnvironment(
  environment: Environment = process.env,
  testSettings: Partial<WorkerSettings> = {}
) {
  const database = workerEnvironmentSchema.safeParse({ WORKER_DATABASE_URL: environment.WORKER_DATABASE_URL });
  const settings = workerSettingsSchema.safeParse({ ...DEFAULT_WORKER_SETTINGS, ...testSettings });

  if (!database.success) {
    const invalidVariables = [...new Set(database.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida para o worker: ${invalidVariables.join(", ")}.`);
  }

  if (!settings.success) {
    const invalidVariables = [...new Set(settings.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração interna inválida para o worker: ${invalidVariables.join(", ")}.`);
  }

  return { ...database.data, ...settings.data };
}

export type WorkerEnvironment = ReturnType<typeof readWorkerEnvironment>;
