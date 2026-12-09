import { z } from "zod";

export const jobTypes = ["CONTACT_NOTIFICATION", "GOOGLE_REVIEWS_SYNC"] as const;
export type JobType = (typeof jobTypes)[number];

export const jobPayloadSchemas = {
  CONTACT_NOTIFICATION: z.object({
    contactRequestId: z.string().uuid()
  }).strict(),
  GOOGLE_REVIEWS_SYNC: z.object({
    establishmentKey: z.literal("golden-contadores"),
    cycleId: z.string().uuid()
  }).strict()
} as const;

export type ContactNotificationPayload = z.output<typeof jobPayloadSchemas.CONTACT_NOTIFICATION>;
export type GoogleReviewsSyncPayload = z.output<typeof jobPayloadSchemas.GOOGLE_REVIEWS_SYNC>;

export type JobFailureKind = "transient" | "permanent" | "indeterminate";
export type JobFailureCode =
  | "TRANSIENT_FAILURE"
  | "PERMANENT_FAILURE"
  | "RESULT_INDETERMINATE"
  | "HANDLER_TIMEOUT"
  | "INVALID_PAYLOAD"
  | "HANDLER_DISABLED"
  | "LEASE_EXPIRED"
  | "INTERNAL_FAILURE";

export type JobFailure = {
  kind: JobFailureKind;
  code: JobFailureCode;
  message: string;
  reconciliationRequired: boolean;
};

const safeFailureMessages: Record<JobFailureCode, string> = {
  TRANSIENT_FAILURE: "Falha transitória durante o processamento.",
  PERMANENT_FAILURE: "A tarefa foi rejeitada e não será repetida automaticamente.",
  RESULT_INDETERMINATE: "O resultado não foi confirmado; reconciliação é necessária.",
  HANDLER_TIMEOUT: "O handler excedeu o tempo limite; reconciliação é necessária.",
  INVALID_PAYLOAD: "O payload persistido não corresponde ao contrato da tarefa.",
  HANDLER_DISABLED: "O tipo de tarefa não possui handler operacional habilitado.",
  LEASE_EXPIRED: "A reserva expirou antes de a tarefa terminar.",
  INTERNAL_FAILURE: "Falha interna durante o processamento."
};

export class JobExecutionError extends Error {
  constructor(
    readonly kind: JobFailureKind,
    readonly code: JobFailureCode
  ) {
    super(safeFailureMessages[code]);
    this.name = "JobExecutionError";
  }
}

export function classifyJobFailure(error: unknown): JobFailure {
  if (error instanceof JobExecutionError) {
    return {
      kind: error.kind,
      code: error.code,
      message: safeFailureMessages[error.code],
      reconciliationRequired: error.kind === "indeterminate"
    };
  }

  return {
    kind: "indeterminate",
    code: "RESULT_INDETERMINATE",
    message: safeFailureMessages.RESULT_INDETERMINATE,
    reconciliationRequired: true
  };
}

export type JobHandlerContext = {
  jobId: string;
  attempt: number;
  workerId: string;
  lockedBy: string;
  lockToken: string;
  signal: AbortSignal;
};

export type JobHandlerResult =
  | { kind: "deferred"; runAt: Date; code: "WAITING_EMAIL_QUOTA" | "EMAIL_CHANNEL_DISABLED" | "EMAIL_PROVIDER_UNAVAILABLE" | "EMAIL_RECONCILIATION_REQUIRED" | "GOOGLE_RETRY" }
  | { kind: "complete" };

export type JobHandler<Payload = unknown> = (
  payload: Payload,
  context: JobHandlerContext
) => Promise<void | JobHandlerResult>;

export type JobDefinition<Payload = unknown> = {
  type: JobType;
  payloadSchema: z.ZodType<Payload>;
  handler: JobHandler<Payload> | null;
  enabled: boolean;
  maxAttempts: number;
  timeoutMs: number;
  idempotency: "type-and-canonical-payload";
  classifyError: (error: unknown) => JobFailure;
};

export type JobRegistry = Record<JobType, JobDefinition<unknown>>;

export const jobRegistry: JobRegistry = {
  CONTACT_NOTIFICATION: {
    type: "CONTACT_NOTIFICATION",
    payloadSchema: jobPayloadSchemas.CONTACT_NOTIFICATION,
    handler: null,
    enabled: false,
    maxAttempts: 5,
    timeoutMs: 60_000,
    idempotency: "type-and-canonical-payload",
    classifyError: classifyJobFailure
  },
  GOOGLE_REVIEWS_SYNC: {
    type: "GOOGLE_REVIEWS_SYNC",
    payloadSchema: jobPayloadSchemas.GOOGLE_REVIEWS_SYNC,
    handler: null,
    enabled: false,
    maxAttempts: 5,
    timeoutMs: 8 * 60_000,
    idempotency: "type-and-canonical-payload",
    classifyError: classifyJobFailure
  }
};

export function parseJobPayload(type: JobType, payload: unknown) {
  return jobRegistry[type].payloadSchema.parse(payload);
}

export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;

  const object = value as Record<string, unknown>;
  const entries = Object.keys(object).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`);
  return `{${entries.join(",")}}`;
}
