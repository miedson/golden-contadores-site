import type { WorkerEnvironment } from "../config/worker-env";
import type { PrismaClient } from "../generated/prisma/client";
import type { JobFailure } from "../modules/jobs/job-contract";
import type { JobRegistry } from "../modules/jobs/job-contract";
import { retryDelayMs } from "../modules/jobs/job-backoff";
import {
  completeJob,
  deferJob,
  recordJobFailure,
  renewLease,
  type ClaimedJob
} from "./queue-store";
import { workerLog } from "./logger";

export type ManagedJobExecution = {
  promise: Promise<void>;
  cancel: (reason: string) => void;
};

function waitForAbort(signal: AbortSignal) {
  if (signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function waitForInterval(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const finish = () => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    };
    const onAbort = () => {
      clearTimeout(timer);
      finish();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export function createJobProcessor(input: {
  prisma: PrismaClient;
  registry: JobRegistry;
  config: WorkerEnvironment;
  workerId: string;
}): (job: ClaimedJob) => ManagedJobExecution {
  return (job) => {
    const shutdownController = new AbortController();
    const leaseLostController = new AbortController();
    const timeoutController = new AbortController();
    const renewalStopController = new AbortController();
    const signal = AbortSignal.any([
      shutdownController.signal,
      leaseLostController.signal,
      timeoutController.signal
    ]);
    const definition = input.registry[job.jobType];
    const startedAt = Date.now();
    let renewalLogged = false;

    const cancel = (reason: string) => {
      if (!shutdownController.signal.aborted) {
        shutdownController.abort(reason);
      }
    };

    const renewalLoop = async () => {
      while (!renewalStopController.signal.aborted) {
        await waitForInterval(input.config.WORKER_LEASE_RENEW_INTERVAL_MS, renewalStopController.signal);
        if (renewalStopController.signal.aborted) return;

        try {
          const renewed = await renewLease(input.prisma, job, input.config.WORKER_LEASE_DURATION_MS);
          if (!renewed) {
            leaseLostController.abort();
            workerLog("warn", "job_lease_lost", {
              workerId: input.workerId,
              jobId: job.id,
              type: job.jobType,
              attempt: job.attempts,
              code: "LEASE_OWNERSHIP_LOST"
            });
            return;
          }
        } catch {
          leaseLostController.abort();
          workerLog("warn", "job_lease_lost", {
            workerId: input.workerId,
            jobId: job.id,
            type: job.jobType,
            attempt: job.attempts,
            code: "LEASE_RENEWAL_UNCONFIRMED"
          });
          return;
        }
      }
    };

    const promise = (async () => {
      const payloadResult = definition?.payloadSchema.safeParse(job.payload);
      const payload = payloadResult?.success
        ? payloadResult.data as { contactRequestId?: string; establishmentKey?: string }
        : null;
      const payloadMatchesJob = job.contactRequestId === null
        ? job.jobType === "GOOGLE_REVIEWS_SYNC" && payload?.establishmentKey === "golden-contadores"
        : payload?.contactRequestId === job.contactRequestId;
      if (
        !definition
        || !definition.enabled
        || !definition.handler
        || !payloadResult?.success
        || !payloadMatchesJob
      ) {
        await persistFailure({
          kind: "permanent",
          code: !payloadResult?.success ? "INVALID_PAYLOAD" : "HANDLER_DISABLED",
          message: !payloadResult?.success
            ? "O payload persistido não corresponde ao contrato da tarefa."
            : "O tipo de tarefa não possui handler operacional habilitado.",
          reconciliationRequired: false
        });
        return;
      }

      workerLog("info", "job_processing_started", {
        workerId: input.workerId,
        jobId: job.id,
        type: job.jobType,
        attempt: job.attempts
      });

      const timeoutTimer = setTimeout(() => timeoutController.abort(), definition.timeoutMs);
      const renewalPromise = renewalLoop().catch(() => undefined);
      const stopRenewal = async () => {
        renewalStopController.abort();
        await renewalPromise;
      };
      const handlerPromise = Promise.resolve().then(() => definition.handler!(payloadResult.data, {
        jobId: job.id,
        attempt: job.attempts,
        workerId: input.workerId,
        lockedBy: job.lockedBy,
        lockToken: job.lockToken,
        signal
      })).then(
        (result) => ({ kind: "completed" as const, result }),
        (error: unknown) => ({ kind: "error" as const, error })
      );

      try {
        const outcome = await Promise.race([
          handlerPromise,
          waitForAbort(timeoutController.signal).then(() => ({ kind: "timeout" as const })),
          waitForAbort(leaseLostController.signal).then(() => ({ kind: "lease_lost" as const })),
          waitForAbort(shutdownController.signal).then(() => ({ kind: "shutdown" as const }))
        ]);
        clearTimeout(timeoutTimer);

        if (outcome.kind === "lease_lost" || leaseLostController.signal.aborted) {
          await handlerPromise.catch(() => undefined);
          return;
        }
        if (outcome.kind === "shutdown" || shutdownController.signal.aborted) {
          workerLog("warn", "job_cancelled_for_shutdown", {
            workerId: input.workerId,
            jobId: job.id,
            type: job.jobType,
            attempt: job.attempts
          });
          await stopRenewal();
          await handlerPromise.catch(() => undefined);
          return;
        }

        const timedOut = outcome.kind === "timeout" || timeoutController.signal.aborted;
        await stopRenewal();
        if (outcome.kind === "completed" && !timedOut) {
          if (outcome.result?.kind === "deferred") {
            try {
              const deferred = await deferJob(input.prisma, job, outcome.result.runAt, outcome.result.code);
              if (!deferred) {
                workerLog("warn", "job_lease_lost", {
                  workerId: input.workerId,
                  jobId: job.id,
                  type: job.jobType,
                  attempt: job.attempts,
                  code: "DEFER_UPDATE_REJECTED"
                });
                return;
              }
              workerLog("info", "job_deferred", {
                workerId: input.workerId,
                jobId: job.id,
                type: job.jobType,
                attempt: job.attempts,
                runAt: outcome.result.runAt.toISOString(),
                code: outcome.result.code
              });
            } catch {
              workerLog("error", "job_defer_update_failed", {
                workerId: input.workerId,
                jobId: job.id,
                type: job.jobType,
                attempt: job.attempts,
                code: "JOB_STATE_UPDATE_FAILED"
              });
            }
            return;
          }
          try {
            const completed = await completeJob(input.prisma, job);
            if (!completed) {
              workerLog("warn", "job_lease_lost", {
                workerId: input.workerId,
                jobId: job.id,
                type: job.jobType,
                attempt: job.attempts,
                code: "COMPLETION_REJECTED"
              });
              return;
            }

            workerLog("info", "job_completed", {
              workerId: input.workerId,
              jobId: job.id,
              type: job.jobType,
              attempt: job.attempts,
              durationMs: Date.now() - startedAt
            });
          } catch {
            workerLog("error", "job_completion_update_failed", {
              workerId: input.workerId,
              jobId: job.id,
              type: job.jobType,
              attempt: job.attempts,
              code: "JOB_STATE_UPDATE_FAILED"
            });
          }
          return;
        }

        const failure = timedOut
          ? {
              kind: "indeterminate" as const,
              code: "HANDLER_TIMEOUT" as const,
              message: "O handler excedeu o tempo limite; reconciliação é necessária.",
              reconciliationRequired: true
            }
          : definition.classifyError(outcome.kind === "error" ? outcome.error : undefined);

        await persistFailure(failure);
        if (timedOut) await handlerPromise.catch(() => undefined);
      } finally {
        clearTimeout(timeoutTimer);
        await stopRenewal();
      }
    })().catch(() => {
      workerLog("error", "job_processor_failed", {
        workerId: input.workerId,
        jobId: job.id,
        type: job.jobType,
        attempt: job.attempts,
        code: "JOB_PROCESSOR_FAILED"
      });
    });

    async function persistFailure(failure: JobFailure) {
      if (leaseLostController.signal.aborted || shutdownController.signal.aborted) return;

      const retryDelay = retryDelayMs(
        job.attempts,
        input.config.WORKER_RETRY_BASE_DELAY_MS,
        input.config.WORKER_RETRY_MAX_DELAY_MS
      );

      try {
        const status = await recordJobFailure(
          input.prisma,
          job,
          failure,
          retryDelay,
          input.config.WORKER_MAX_ATTEMPTS
        );

        if (!status) {
          workerLog("warn", "job_lease_lost", {
            workerId: input.workerId,
            jobId: job.id,
            type: job.jobType,
            attempt: job.attempts,
            code: "FAILURE_UPDATE_REJECTED"
          });
          return;
        }

        if (status === "PENDING") {
          workerLog("warn", "job_retry_scheduled", {
            workerId: input.workerId,
            jobId: job.id,
            type: job.jobType,
            attempt: job.attempts,
            retryDelayMs: retryDelay,
            code: failure.code
          });
        } else {
          workerLog("error", "job_failed", {
            workerId: input.workerId,
            jobId: job.id,
            type: job.jobType,
            attempt: job.attempts,
            reconciliationRequired: failure.reconciliationRequired,
            code: failure.code
          });
        }
      } catch {
        workerLog("error", "job_failure_update_failed", {
          workerId: input.workerId,
          jobId: job.id,
          type: job.jobType,
          attempt: job.attempts,
          code: "JOB_STATE_UPDATE_FAILED"
        });
      }
    }

    return { promise, cancel };
  };
}
