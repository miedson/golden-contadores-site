import { z } from "zod";
import {
  contactServiceReasons,
  generalContactReasons,
  isContactReasonId,
  isServiceId,
  isSolutionCategoryId
} from "../../../components/solutions/solution-data";

export const contactOrigins = [
  "header",
  "hero",
  "solution",
  "other",
  "contact-section",
  "dentistry"
] as const;

export type ContactOrigin = (typeof contactOrigins)[number];

export function nationalPhoneDigits(value: string) {
  let digits = value.replace(/\D/g, "");
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 11);
}

export function normalizeBrazilianPhone(value: string) {
  const digits = nationalPhoneDigits(value);
  const hasValidLength = digits.length === 10 || digits.length === 11;
  const hasValidAreaCode = Number(digits.slice(0, 2)) >= 11;

  return hasValidLength && hasValidAreaCode ? `+55${digits}` : "";
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const namePattern = /^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:[ \t]+[\p{L}\p{M}'’.-]+)*$/u;

export const contactRequestInputSchema = z.object({
  name: z.string()
    .trim()
    .min(2, "Informe seu nome completo.")
    .max(120, "O nome deve ter até 120 caracteres.")
    .regex(namePattern, "Informe seu nome completo."),
  whatsapp: z.string()
    .max(32, "Confira o número de WhatsApp.")
    .transform(normalizeBrazilianPhone)
    .refine(Boolean, "Informe um número com DDD e telefone válidos."),
  email: z.string()
    .trim()
    .max(160, "O e-mail deve ter até 160 caracteres.")
    .refine((value) => !value || emailPattern.test(value), "Confira o formato do e-mail ou deixe o campo vazio.")
    .transform((value) => value ? value.toLowerCase() : null)
    .optional()
    .default(""),
  reasonId: z.string()
    .max(64, "Selecione como podemos ajudar.")
    .refine(isContactReasonId, "Selecione como podemos ajudar."),
  notes: z.string()
    .max(600, "A mensagem deve ter até 600 caracteres.")
    .trim()
    .transform((value) => value || null)
    .optional()
    .default(""),
  origin: z.enum(contactOrigins, { error: "A origem do contato é inválida." }),
  serviceId: z.string().max(64).optional(),
  categoryId: z.string().max(64).optional()
}).strict().superRefine((input, context) => {
  if (input.categoryId && !isSolutionCategoryId(input.categoryId)) {
    context.addIssue({
      code: "custom",
      path: ["categoryId"],
      message: "A categoria selecionada é inválida."
    });
  }

  if (input.serviceId && !isServiceId(input.serviceId)) {
    context.addIssue({
      code: "custom",
      path: ["serviceId"],
      message: "O serviço selecionado é inválido."
    });
  }

  const reasonServiceId = input.reasonId.startsWith("service:")
    ? input.reasonId.slice("service:".length)
    : undefined;

  if (reasonServiceId && input.serviceId && reasonServiceId !== input.serviceId) {
    context.addIssue({
      code: "custom",
      path: ["serviceId"],
      message: "O serviço deve corresponder ao assunto selecionado."
    });
  }

  if (!reasonServiceId && input.serviceId) {
    context.addIssue({
      code: "custom",
      path: ["serviceId"],
      message: "O serviço deve corresponder ao assunto selecionado."
    });
  }
}).transform((input) => {
  const reason = [...generalContactReasons, ...contactServiceReasons]
    .find((option) => option.value === input.reasonId);
  const service = input.reasonId.startsWith("service:")
    ? input.reasonId.slice("service:".length)
    : null;

  return {
    name: input.name,
    whatsapp: input.whatsapp,
    email: input.email || null,
    subject: reason?.label ?? "",
    message: input.notes || null,
    source: input.origin,
    service
  };
});

export type ContactRequestInput = z.input<typeof contactRequestInputSchema>;

export type NormalizedContactRequest = z.output<typeof contactRequestInputSchema>;
