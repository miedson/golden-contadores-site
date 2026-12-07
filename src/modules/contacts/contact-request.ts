import "server-only";
import type { PrismaClient } from "../../generated/prisma/client";
import { getPrismaClient } from "../../database/prisma";
import {
  enqueueJobInTransaction,
  jobIdempotencyKeySchema,
  JobIdempotencyConflictError
} from "../jobs/job-persistence";
import {
  contactRequestInputSchema,
  type NormalizedContactRequest
} from "./contact-request-schema";

type ContactRequestWriter = Pick<PrismaClient, "$transaction">;

export class ContactRequestValidationError extends Error {
  readonly issues: Array<{ field: string; message: string }>;

  constructor(issues: Array<{ field: string; message: string }>) {
    super("Os dados da solicitação de contato são inválidos.");
    this.name = "ContactRequestValidationError";
    this.issues = issues;
  }
}

export class ContactRequestPersistenceError extends Error {
  constructor() {
    super("Não foi possível registrar a solicitação de contato.");
    this.name = "ContactRequestPersistenceError";
  }
}

export class ContactRequestIdempotencyConflictError extends Error {
  constructor() {
    super("A solicitação já foi registrada com uma chave incompatível.");
    this.name = "ContactRequestIdempotencyConflictError";
  }
}

export async function createContactRequest(
  input: unknown,
  idempotencyKey: string,
  writer: ContactRequestWriter = getPrismaClient()
) {
  const parsed = contactRequestInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ContactRequestValidationError(parsed.error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message
    })));
  }

  const keyResult = jobIdempotencyKeySchema.safeParse(idempotencyKey);
  if (!keyResult.success) {
    throw new ContactRequestValidationError([{
      field: "idempotencyKey",
      message: "A chave de idempotência da solicitação é inválida."
    }]);
  }

  const normalized: NormalizedContactRequest = parsed.data;

  try {
    return await writer.$transaction(async (transaction) => {
      const rows = await transaction.$queryRaw<Array<{ id: string }>>`
        INSERT INTO public.contact_requests
          (name, whatsapp, email, subject, message, source, service)
        VALUES (
          ${normalized.name},
          ${normalized.whatsapp},
          ${normalized.email},
          ${normalized.subject},
          ${normalized.message},
          ${normalized.source},
          ${normalized.service}
        )
        RETURNING id::text AS id
      `;

      if (!rows[0]) throw new Error("Contact request insert returned no identifier.");

      const job = await enqueueJobInTransaction(transaction, {
        type: "CONTACT_NOTIFICATION",
        payload: { contactRequestId: rows[0].id },
        idempotencyKey: keyResult.data
      });

      return { id: rows[0].id, jobId: job.id };
    });
  } catch (error) {
    if (error instanceof JobIdempotencyConflictError) {
      throw new ContactRequestIdempotencyConflictError();
    }
    throw new ContactRequestPersistenceError();
  }
}
