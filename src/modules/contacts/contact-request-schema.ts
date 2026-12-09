import { z } from "zod";
import {
  contactServiceReasons,
  generalContactReasons,
  isContactReasonId,
  isServiceId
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
  const rawDigits = value.replace(/\D/g, "");
  let digits = rawDigits;
  const explicitInternationalPrefix = /^\s*(?:\+|00)/u.test(value);

  if (explicitInternationalPrefix) {
    if (/^\s*\+/u.test(value) && rawDigits.startsWith("55")) digits = rawDigits.slice(2);
    else if (/^\s*00/u.test(value) && rawDigits.startsWith("0055")) digits = rawDigits.slice(4);
    else return "";
  } else if ((digits.length === 14 || digits.length === 15) && digits.startsWith("0055")) {
    digits = digits.slice(4);
  } else if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) {
    digits = digits.slice(2);
  }

  return digits.length <= 11 ? digits : "";
}

export function normalizeBrazilianPhone(value: string) {
  const digits = nationalPhoneDigits(value);
  const hasValidLength = digits.length === 10 || digits.length === 11;
  const hasValidAreaCode = Number(digits.slice(0, 2)) >= 11;

  return hasValidLength && hasValidAreaCode ? `+55${digits}` : "";
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u;
const forbiddenFieldControls = /[\u0000-\u001F\u007F-\u009F]/u;
const forbiddenMessageControls = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u;

export const contactRequestInputSchema = z.object({
  name: z.string()
    .trim()
    .min(2, "Informe seu nome completo.")
    .max(120, "O nome deve ter até 120 caracteres.")
    .refine((value) => /\p{L}/u.test(value) && !forbiddenFieldControls.test(value), "Informe um nome válido."),
  whatsapp: z.string()
    .max(32, "Confira o número de WhatsApp.")
    .regex(/^\+?[\d\s().-]+$/u, "Confira o número de WhatsApp.")
    .transform(normalizeBrazilianPhone)
    .refine(Boolean, "Informe um número com DDD e telefone válidos."),
  email: z.string()
    .trim()
    .max(160, "O e-mail deve ter até 160 caracteres.")
    .refine((value) => !forbiddenFieldControls.test(value), "Confira o formato do e-mail ou deixe o campo vazio.")
    .refine((value) => !value || emailPattern.test(value), "Confira o formato do e-mail ou deixe o campo vazio.")
    .transform((value) => {
      if (!value) return null;
      const separator = value.lastIndexOf("@");
      return value.slice(0, separator) + "@" + value.slice(separator + 1).toLowerCase();
    })
    .optional()
    .default(""),
  reasonId: z.string()
    .max(64, "Selecione como podemos ajudar.")
    .refine(isContactReasonId, "Selecione como podemos ajudar."),
  notes: z.string()
    .max(600, "A mensagem deve ter até 600 caracteres.")
    .refine((value) => !forbiddenMessageControls.test(value), "Remova caracteres inválidos da mensagem.")
    .trim()
    .transform((value) => value || null)
    .optional()
    .default(""),
  origin: z.enum(contactOrigins, { error: "A origem do contato é inválida." }),
  serviceId: z.string().max(64).optional()
}).strict().superRefine((input, context) => {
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
