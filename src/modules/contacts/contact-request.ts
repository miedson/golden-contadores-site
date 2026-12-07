import "server-only";
import type { PrismaClient } from "../../generated/prisma/client";
import { getPrismaClient } from "../../database/prisma";
import {
  contactRequestInputSchema,
  type NormalizedContactRequest
} from "./contact-request-schema";

type ContactRequestWriter = Pick<PrismaClient, "$queryRaw">;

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

export async function createContactRequest(input: unknown, writer?: ContactRequestWriter) {
  const parsed = contactRequestInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new ContactRequestValidationError(parsed.error.issues.map((issue) => ({
      field: issue.path.map(String).join("."),
      message: issue.message
    })));
  }

  const normalized: NormalizedContactRequest = parsed.data;

  try {
    const client = writer ?? getPrismaClient();
    const rows = await client.$queryRaw<Array<{ id: string }>>`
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
      RETURNING id
    `;

    if (!rows[0]) throw new Error("Contact request insert returned no identifier.");
    return rows[0];
  } catch {
    throw new ContactRequestPersistenceError();
  }
}
