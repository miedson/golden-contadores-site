import { hostname } from "node:os";
import { randomUUID } from "node:crypto";
import { readWorkerEnvironment } from "../config/worker-env";
import { createPrismaClient } from "../database/prisma-client";
import { jobRegistry } from "../modules/jobs/job-contract";
import { WorkerHealth } from "./health";
import { JobNotificationListener } from "./listener";
import { workerLog } from "./logger";
import { createJobProcessor } from "./processor";
import { JobScheduler } from "./scheduler";

async function runWorker() {
  const config = readWorkerEnvironment();
  const workerId = `${hostname()}:${process.pid}:${randomUUID().slice(0, 8)}`;
  const health = new WorkerHealth();
  const prisma = createPrismaClient(config.WORKER_DATABASE_URL);

  const scheduler = new JobScheduler({
    prisma,
    registry: jobRegistry,
    config,
    workerId,
    health,
    execute: createJobProcessor({ prisma, registry: jobRegistry, config, workerId })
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
    enabledTypes: Object.values(jobRegistry).filter((definition) => definition.enabled && definition.handler).length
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
