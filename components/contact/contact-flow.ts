import {
  isContactReasonId,
  isServiceId,
  isSolutionCategoryId,
  type ServiceId,
  type SolutionCategoryId,
} from "@/components/solutions/solution-data";
import type { ContactOrigin } from "@/src/modules/contacts/contact-request-schema";

export type { ContactOrigin } from "@/src/modules/contacts/contact-request-schema";

export type ContactOpenRequest = {
  origin: ContactOrigin;
  serviceId?: ServiceId;
  categoryId?: SolutionCategoryId;
  reasonId?: string;
};

export type ContactPayload = {
  name: string;
  whatsapp: string;
  email: string;
  reasonId: string;
  notes: string;
  origin: ContactOrigin;
  serviceId?: ServiceId;
};

export type ContactPublicConfiguration = { available: true; siteKey: string } | { available: false };

export class ContactSubmissionError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly fields: Record<string, string> = {}
  ) {
    super("Não foi possível concluir sua solicitação.");
    this.name = "ContactSubmissionError";
  }
}

export const CONTACT_DIALOG_OPEN_EVENT = "golden:contact-dialog-open";

export function requestContactDialog(request: ContactOpenRequest) {
  if (typeof window === "undefined") return;

  const safeRequest: ContactOpenRequest = {
    origin: request.origin,
    ...(request.serviceId && isServiceId(request.serviceId)
      ? { serviceId: request.serviceId }
      : {}),
    ...(request.categoryId && isSolutionCategoryId(request.categoryId)
      ? { categoryId: request.categoryId }
      : {}),
    ...(request.reasonId && isContactReasonId(request.reasonId)
      ? { reasonId: request.reasonId }
      : {})
  };

  window.dispatchEvent(new CustomEvent<ContactOpenRequest>(CONTACT_DIALOG_OPEN_EVENT, {
    detail: safeRequest
  }));
}

export async function readContactPublicConfiguration(): Promise<ContactPublicConfiguration> {
  try {
    const response = await fetch("/api/contact/config", {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(5_000)
    });
    if (!response.ok) return { available: false };
    const result: unknown = await response.json();
    if (
      result !== null && typeof result === "object" &&
      "available" in result && result.available === true &&
      "siteKey" in result && typeof result.siteKey === "string"
    ) {
      return { available: true, siteKey: result.siteKey };
    }
  } catch {
    // Keep the contact channel closed if dynamic public configuration is unavailable.
  }
  return { available: false };
}

export async function submitContactRequest(
  payload: ContactPayload,
  idempotencyKey: string,
  turnstileToken: string,
  honeypot: string
): Promise<void> {
  let response: Response;
  try {
    response = await fetch("/api/contact", {
      method: "POST",
      mode: "same-origin",
      credentials: "omit",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey
      },
      body: JSON.stringify({ ...payload, turnstileToken, honeypot }),
      signal: AbortSignal.timeout(15_000)
    });
  } catch {
    throw new ContactSubmissionError("REQUEST_OUTCOME_UNKNOWN", 0);
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    throw new ContactSubmissionError("INVALID_SERVER_RESPONSE", response.status);
  }

  const body = result !== null && typeof result === "object" ? result as Record<string, unknown> : {};
  if (
    (response.status === 200 || response.status === 201) &&
    body.ok === true && body.code === "CONTACT_RECEIVED"
  ) return;

  const fields = body.fields !== null && typeof body.fields === "object"
    ? Object.fromEntries(Object.entries(body.fields).filter((entry): entry is [string, string] =>
      typeof entry[1] === "string"
    ))
    : {};
  throw new ContactSubmissionError(
    typeof body.code === "string" ? body.code : "CONTACT_UNAVAILABLE",
    response.status,
    fields
  );
}
