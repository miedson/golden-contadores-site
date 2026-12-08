import type { WorkerEnvironment } from "../config/worker-env";
import type { PrismaClient } from "../generated/prisma/client";
import type { JobRegistry } from "../modules/jobs/job-contract";
import { claimJobs, nextEligibleDelayMs, releaseUnstartedJob, type ClaimedJob } from "./queue-store";
import type { WorkerHealth } from "./health";
import type { ManagedJobExecution } from "./processor";
import { workerLog } from "./logger";

function databaseErrorIsTransient(error: unknown) {
  if (!error || typeof error !== "object" || !("code" in error)) return false;
  const code = String((error as { code?: unknown }).code ?? "");
  return (
    code.startsWith("08")
    || ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "EHOSTUNREACH", "57P01", "57P02", "57P03", "P1001", "P1002", "P2024"].includes(code)
  );
}

export class JobScheduler {
  private running = false;
  private stopping = false;
  private searchRequested = false;
  private searchPromise: Promise<void> | null = null;
  private pollTimer: NodeJS.Timeout | null = null;
  private futureWakeTimer: NodeJS.Timeout | null = null;
  private readonly active = new Map<string, ManagedJobExecution>();

  constructor(private readonly input: {
    prisma: PrismaClient;
    registry: JobRegistry;
    config: WorkerEnvironment;
    workerId: string;
    health: WorkerHealth;
    beforeSearch?: () => Promise<void>;
    execute: (job: ClaimedJob) => ManagedJobExecution;
  }) {}

  start() {
    if (this.running) return;
    this.running = true;
    this.input.health.setSchedulerState("running");
    this.pollTimer = setInterval(() => this.requestSearch(), this.input.config.WORKER_POLL_INTERVAL_MS);
    this.requestSearch();
  }

  requestSearch() {
    if (!this.running || this.stopping) return;
    this.searchRequested = true;
    if (this.searchPromise) return;

    this.searchPromise = this.drain().finally(() => {
      this.searchPromise = null;
      if (this.searchRequested && !this.stopping) this.requestSearch();
    });
  }

  async stop(timeoutMs: number) {
    if (this.stopping) return;
    this.stopping = true;
    this.running = false;
    this.searchRequested = false;
    this.input.health.setSchedulerState("stopping");

    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.futureWakeTimer) clearTimeout(this.futureWakeTimer);
    this.pollTimer = null;
    this.futureWakeTimer = null;

    const deadline = Date.now() + timeoutMs;
    if (this.searchPromise) {
      await this.waitUntil(deadline, this.searchPromise);
    }

    while (this.active.size > 0 && Date.now() < deadline) {
      const pending = Promise.allSettled([...this.active.values()].map((execution) => execution.promise));
      await this.waitUntil(deadline, pending);
      if (Date.now() >= deadline) break;
    }

    if (this.active.size > 0) {
      workerLog("warn", "shutdown_deadline_reached", {
        workerId: this.input.workerId,
        activeJobs: this.active.size
      });
      for (const execution of this.active.values()) execution.cancel("shutdown deadline reached");
    }
  }

  private async waitUntil(deadline: number, work: Promise<unknown>) {
    const remaining = Math.max(0, deadline - Date.now());
    if (remaining === 0) return false;

    let timer: NodeJS.Timeout | null = null;
    const completed = await Promise.race([
      work.then(() => true, () => true),
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), remaining);
      })
    ]);
    if (timer) clearTimeout(timer);
    return completed;
  }

  private async drain() {
    try {
      do {
        this.searchRequested = false;
        if (this.stopping) return;

        try {
          await this.input.beforeSearch?.();
        } catch {
          workerLog("warn", "google_reviews_schedule_maintenance_failed", {
            workerId: this.input.workerId,
            code: "GOOGLE_SCHEDULE_MAINTENANCE_FAILED"
          });
        }

        const capacity = this.input.config.WORKER_CONCURRENCY - this.active.size;
        if (capacity <= 0) return;

        const result = await claimJobs(this.input.prisma, {
          workerId: this.input.workerId,
          capacity,
          leaseDurationMs: this.input.config.WORKER_LEASE_DURATION_MS,
          maxAttempts: this.input.config.WORKER_MAX_ATTEMPTS,
          registry: this.input.registry
        });

        this.input.health.setDatabaseConnected(true);
        this.input.health.setSchedulerState("running");
        this.input.health.heartbeat();

        if (this.stopping) {
          await Promise.all(result.jobs.map((job) => releaseUnstartedJob(this.input.prisma, job).catch(() => false)));
          return;
        }

        for (const recovered of result.recovered) {
          workerLog(recovered.status === "FAILED" ? "error" : "warn", "job_lease_recovered", {
            workerId: this.input.workerId,
            jobId: recovered.id,
            type: recovered.jobType,
            attempt: recovered.attempts,
            status: recovered.status,
            code: "LEASE_EXPIRED"
          });
        }

        for (const job of result.jobs) this.startJob(job);

        await this.scheduleNextWake();
      } while (this.searchRequested && !this.stopping);
    } catch (error) {
      this.input.health.setDatabaseConnected(false);
      if (!databaseErrorIsTransient(error)) this.input.health.setSchedulerState("degraded");
      workerLog("warn", "queue_scan_failed", {
        workerId: this.input.workerId,
        code: databaseErrorIsTransient(error) ? "QUEUE_DATABASE_UNAVAILABLE" : "QUEUE_SCAN_FAILED"
      });
    }
  }

  private startJob(job: ClaimedJob) {
    let execution: ManagedJobExecution;
    try {
      execution = this.input.execute(job);
    } catch {
      workerLog("error", "job_processor_start_failed", {
        workerId: this.input.workerId,
        jobId: job.id,
        type: job.jobType,
        attempt: job.attempts,
        code: "JOB_PROCESSOR_START_FAILED"
      });
      return;
    }

    this.active.set(job.id, execution);
    workerLog("info", "job_reserved", {
      workerId: this.input.workerId,
      jobId: job.id,
      type: job.jobType,
      attempt: job.attempts,
      activeJobs: this.active.size
    });

    void execution.promise.finally(() => {
      this.active.delete(job.id);
      this.input.health.heartbeat();
      this.requestSearch();
    });
  }

  private async scheduleNextWake() {
    if (this.futureWakeTimer) clearTimeout(this.futureWakeTimer);
    this.futureWakeTimer = null;
    if (this.stopping || this.active.size >= this.input.config.WORKER_CONCURRENCY) return;

    const delay = await nextEligibleDelayMs(
      this.input.prisma,
      this.input.registry,
      this.input.config.WORKER_MAX_ATTEMPTS
    );
    if (delay === null || this.stopping) return;

    const wakeInMs = Math.max(250, Math.min(this.input.config.WORKER_POLL_INTERVAL_MS, delay));
    this.futureWakeTimer = setTimeout(() => {
      this.futureWakeTimer = null;
      this.requestSearch();
    }, wakeInMs);
  }
}
