import {
  isModernContactReasonId,
  isModernServiceId,
  isModernSolutionCategoryId,
  type ModernServiceId,
  type ModernSolutionCategoryId,
} from "./solution-data";

export type ModernContactOrigin = "header" | "hero" | "solution" | "other" | "contact-section" | "dentistry";

export type ModernContactOpenRequest = {
  origin: ModernContactOrigin;
  serviceId?: ModernServiceId;
  categoryId?: ModernSolutionCategoryId;
  reasonId?: string;
};

export type ModernContactPayload = {
  name: string;
  whatsapp: string;
  email: string;
  reasonId: string;
  notes: string;
  origin: ModernContactOrigin;
  serviceId?: ModernServiceId;
  categoryId?: ModernSolutionCategoryId;
};

export const MODERN_CONTACT_OPEN_EVENT = "golden:modern-contact-open";

export function requestModernContact(request: ModernContactOpenRequest) {
  if (typeof window === "undefined") return;

  const safeRequest: ModernContactOpenRequest = {
    origin: request.origin,
    ...(request.serviceId && isModernServiceId(request.serviceId)
      ? { serviceId: request.serviceId }
      : {}),
    ...(request.categoryId && isModernSolutionCategoryId(request.categoryId)
      ? { categoryId: request.categoryId }
      : {}),
    ...(request.reasonId && isModernContactReasonId(request.reasonId)
      ? { reasonId: request.reasonId }
      : {})
  };

  window.dispatchEvent(new CustomEvent<ModernContactOpenRequest>(MODERN_CONTACT_OPEN_EVENT, {
    detail: safeRequest
  }));
}

export async function submitModernContactRequest(
  payload: ModernContactPayload,
  demoEnabled: boolean
): Promise<"demo" | "unavailable"> {
  // This adapter intentionally does not transmit, persist, or log form data.
  void payload;
  return demoEnabled ? "demo" : "unavailable";
}
