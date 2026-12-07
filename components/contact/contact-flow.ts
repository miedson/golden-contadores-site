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
  categoryId?: SolutionCategoryId;
};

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

export async function submitContactRequestDemo(
  payload: ContactPayload,
  demoEnabled: boolean
): Promise<"demo" | "unavailable"> {
  // This adapter intentionally does not transmit, persist, or log form data.
  void payload;
  return demoEnabled ? "demo" : "unavailable";
}
