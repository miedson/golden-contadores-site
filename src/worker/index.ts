import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import { readWorkerEnvironment } from "../config/worker-env";
import { readEmailEnvironment } from "../config/email-env";
import { readGoogleReviewsEnvironment } from "../config/google-reviews-env";
import { createPrismaClient } from "../database/prisma-client";
import { createGoogleReviewsScheduleMonitor } from "../modules/google-reviews/google-reviews-worker";
import { WorkerHealth } from "./health";
import { JobNotificationListener } from "./listener";
import { workerLog } from "./logger";
import { createJobProcessor } from "./processor";
import { JobScheduler } from "./scheduler";
import { createWorkerJobRegistry } from "./job-registry";

async function runWorker() {
  const config = readWorkerEnvironment();
  const emailConfig = readEmailEnvironment();
  const googleConfig = readGoogleReviewsEnvironment();
  const workerId = `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
  const health = new WorkerHealth();
  const prisma = createPrismaClient(config.WORKER_DATABASE_URL);
  const registry = createWorkerJobRegistry(prisma, emailConfig, googleConfig);
  const googleScheduleMonitor = createGoogleReviewsScheduleMonitor({ prisma, config: googleConfig });

  const scheduler = new JobScheduler({
    prisma,
    registry,
    config,
    workerId,
    health,
    beforeSearch: googleScheduleMonitor,
    execute: createJobProcessor({ prisma, registry, config, workerId })
  });

  const listener = new JobNotificationListener(
    config.WORKER_DATABASE_URL,
    () => scheduler.requestSearch(),
    (connected) => health.setDatabaseConnected(connected),
    workerId
  );
  const signalPromise = new Promise<"SIGINT" | "SIGTERM">((resolve) => {
    const onSignal = (signal: "SIGINT" | "SIGTERM") => {
      process.off("SIGINT", onSigint);
      process.off("SIGTERM", onSigterm);
      resolve(signal);
    };
    const onSigint = () => onSignal("SIGINT");
    const onSigterm = () => onSignal("SIGTERM");
    process.on("SIGINT", onSigint);
    process.on("SIGTERM", onSigterm);
  });

  workerLog("info", "worker_starting", {
    workerId,
    concurrency: config.WORKER_CONCURRENCY,
    databasePoolMax: 5,
    listenerConnections: 1,
    enabledTypes: Object.values(registry).filter((definition) => definition.enabled && definition.handler).length,
    emailChannelEnabled: emailConfig.enabled,
    googleReviewsSyncEnabled: googleConfig.enabled,
    googleReviewsSyncIntervalHours: googleConfig.intervalHours
  });

  await listener.start();
  scheduler.start();

  const signal = await signalPromise;

  workerLog("info", "worker_shutdown_started", { workerId, signal });
  await scheduler.stop(config.WORKER_SHUTDOWN_TIMEOUT_MS);
  await listener.close();
  await prisma.$disconnect();
  health.setSchedulerState("stopping");
  workerLog("info", "worker_shutdown_complete", { workerId });
}

void runWorker().catch(async () => {
  workerLog("error", "worker_startup_failed", { code: "WORKER_STARTUP_FAILED" });
  process.exitCode = 1;
});
