import { Buffer } from "node:buffer";
import { z } from "zod";

type Environment = Record<string, string | undefined>;

const originsSchema = z.string().min(1).transform((value, context) => {
  const origins: string[] = [];

  for (const candidate of value.split(",").map((origin) => origin.trim()).filter(Boolean)) {
    try {
      const url = new URL(candidate);
      const isLocalHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
      if (
        (!isLocalHttp && url.protocol !== "https:") ||
        url.username ||
        url.password ||
        url.pathname !== "/" ||
        url.search ||
        url.hash
      ) {
        throw new Error("invalid origin");
      }
      origins.push(url.origin);
    } catch {
      context.addIssue({ code: "custom", message: "CONTACT_ALLOWED_ORIGINS inválido." });
      return z.NEVER;
    }
  }

  const uniqueOrigins = [...new Set(origins)];
  if (uniqueOrigins.length === 0) {
    context.addIssue({ code: "custom", message: "CONTACT_ALLOWED_ORIGINS inválido." });
    return z.NEVER;
  }
  return uniqueOrigins;
});

function secretSchema(name: string) {
  return z.string().min(43).max(128).regex(/^[A-Za-z0-9_+/=-]+$/).refine(
    (value) => Buffer.from(value, "base64").byteLength >= 32,
    `${name} deve conter pelo menos 32 bytes aleatórios.`
  );
}

function optionalSecretSchema(name: string) {
  return z.preprocess(
    (value) => value === "" ? undefined : value,
    secretSchema(name).optional()
  );
}

const enabledContactEnvironmentSchema = z.object({
  CONTACT_TURNSTILE_SITE_KEY: z.string().min(20).max(128).regex(/^[A-Za-z0-9_-]+$/),
  CONTACT_TURNSTILE_SECRET_KEY: z.string().min(20).max(128).regex(/^[A-Za-z0-9_-]+$/),
  CONTACT_ALLOWED_ORIGINS: originsSchema,
  CONTACT_RATE_LIMIT_SECRET: secretSchema("CONTACT_RATE_LIMIT_SECRET"),
  CONTACT_IDEMPOTENCY_SECRET: secretSchema("CONTACT_IDEMPOTENCY_SECRET"),
  CONTACT_IDEMPOTENCY_PREVIOUS_SECRET: optionalSecretSchema("CONTACT_IDEMPOTENCY_PREVIOUS_SECRET"),
  NODE_ENV: z.string().optional()
}).superRefine((value, context) => {
  if (value.NODE_ENV === "production" && /^[123]x/.test(value.CONTACT_TURNSTILE_SITE_KEY)) {
    context.addIssue({
      code: "custom",
      path: ["CONTACT_TURNSTILE_SITE_KEY"],
      message: "Chaves oficiais de teste do Turnstile não podem ser usadas em produção."
    });
  }

  if (value.NODE_ENV === "production" && /^[123]x/.test(value.CONTACT_TURNSTILE_SECRET_KEY)) {
    context.addIssue({
      code: "custom",
      path: ["CONTACT_TURNSTILE_SECRET_KEY"],
      message: "Chaves oficiais de teste do Turnstile não podem ser usadas em produção."
    });
  }
});

export type ContactEnvironment =
  | { requested: false; configured: boolean }
  | { requested: true; configured: false }
  | {
      requested: true;
      configured: true;
      siteKey: string;
      secretKey: string;
      allowedOrigins: string[];
      rateLimitSecret: string;
      idempotencySecret: string;
      previousIdempotencySecret?: string;
    };

export function readContactEnvironment(environment: Environment = process.env): ContactEnvironment {
  if (environment.CONTACT_FORM_ENABLED === undefined || environment.CONTACT_FORM_ENABLED === "false") {
    return { requested: false, configured: true };
  }

  if (environment.CONTACT_FORM_ENABLED !== "true") {
    return { requested: false, configured: false };
  }

  const parsed = enabledContactEnvironmentSchema.safeParse(environment);
  if (!parsed.success) return { requested: true, configured: false };

  return {
    requested: true,
    configured: true,
    siteKey: parsed.data.CONTACT_TURNSTILE_SITE_KEY,
    secretKey: parsed.data.CONTACT_TURNSTILE_SECRET_KEY,
    allowedOrigins: parsed.data.CONTACT_ALLOWED_ORIGINS,
    rateLimitSecret: parsed.data.CONTACT_RATE_LIMIT_SECRET,
    idempotencySecret: parsed.data.CONTACT_IDEMPOTENCY_SECRET,
    ...(parsed.data.CONTACT_IDEMPOTENCY_PREVIOUS_SECRET
      ? { previousIdempotencySecret: parsed.data.CONTACT_IDEMPOTENCY_PREVIOUS_SECRET }
      : {})
  };
}

export function isContactIntakeAvailable(
  config: ContactEnvironment,
  capabilities: {
    notificationHandlerOperational: boolean;
    notificationChannelConfigured: boolean;
    privacyApproved: boolean;
  }
) {
  return config.requested && config.configured &&
    capabilities.notificationHandlerOperational && capabilities.notificationChannelConfigured &&
    capabilities.privacyApproved;
}
