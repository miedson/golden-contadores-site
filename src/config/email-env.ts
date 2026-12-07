import { z } from "zod";

type Environment = Record<string, string | undefined>;

const recipients = z.string().min(1).transform((value, context) => {
  const values = [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
  if (values.length === 0 || values.length > 5) {
    context.addIssue({ code: "custom", message: "EMAIL_NOTIFICATION_TO deve conter de 1 a 5 destinatários." });
    return z.NEVER;
  }
  const checked = z.array(z.string().email().max(254)).safeParse(values);
  if (!checked.success) {
    context.addIssue({ code: "custom", message: "EMAIL_NOTIFICATION_TO contém um endereço inválido." });
    return z.NEVER;
  }
  return checked.data;
});

const fullEmailEnvironmentSchema = z.object({
  EMAIL_NOTIFICATIONS_ENABLED: z.literal("true").transform(() => true),
  EMAIL_NOTIFICATION_TO: recipients,
  EMAIL_FROM_ADDRESS: z.string().email().max(254),
  EMAIL_FROM_NAME: z.string().trim().min(1).max(70).regex(/^[^\r\n<>]+$/).default("Golden Contadores"),
  BREVO_DAILY_LIMIT: z.coerce.number().int().min(1).max(300).default(300),
  RESEND_DAILY_LIMIT: z.coerce.number().int().min(1).max(100).default(100),
  RESEND_MONTHLY_LIMIT: z.coerce.number().int().min(1).max(3000).default(3000),
  EMAIL_QUOTA_MARGIN_PERCENT: z.coerce.number().int().min(0).max(50).default(10),
  EMAIL_PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(30000).default(10000),
  EMAIL_CIRCUIT_FAILURE_THRESHOLD: z.coerce.number().int().min(2).max(20).default(5),
  EMAIL_CIRCUIT_COOLDOWN_MS: z.coerce.number().int().min(30000).max(3600000).default(300000)
}).superRefine((value, context) => {
  if (value.EMAIL_QUOTA_MARGIN_PERCENT === 0) {
    context.addIssue({
      code: "custom",
      path: ["EMAIL_QUOTA_MARGIN_PERCENT"],
      message: "A margem deve ser maior que zero para preservar capacidade diante do consumo externo."
    });
  }
  const internalRecipients = value.EMAIL_NOTIFICATION_TO.length;
  if (Math.floor(value.BREVO_DAILY_LIMIT * (100 - value.EMAIL_QUOTA_MARGIN_PERCENT) / 100) < internalRecipients) {
    context.addIssue({ code: "custom", path: ["BREVO_DAILY_LIMIT"], message: "O limite efetivo do Brevo precisa cobrir os destinatários configurados." });
  }
  if (Math.floor(value.RESEND_DAILY_LIMIT * (100 - value.EMAIL_QUOTA_MARGIN_PERCENT) / 100) < internalRecipients) {
    context.addIssue({ code: "custom", path: ["RESEND_DAILY_LIMIT"], message: "O limite efetivo diário do Resend precisa cobrir os destinatários configurados." });
  }
  if (Math.floor(value.RESEND_MONTHLY_LIMIT * (100 - value.EMAIL_QUOTA_MARGIN_PERCENT) / 100) < internalRecipients) {
    context.addIssue({ code: "custom", path: ["RESEND_MONTHLY_LIMIT"], message: "O limite efetivo mensal do Resend precisa cobrir os destinatários configurados." });
  }
});

export type EmailEnvironment =
  | { enabled: false }
  | {
      enabled: true;
      notificationTo: string[];
      fromAddress: string;
      fromName: string;
      brevoApiKey?: string;
      resendApiKey?: string;
      providerConfigurationIssues: Array<"BREVO" | "RESEND">;
      brevoDailyLimit: number;
      resendDailyLimit: number;
      resendMonthlyLimit: number;
      quotaMarginPercent: number;
      providerTimeoutMs: number;
      circuitFailureThreshold: number;
      circuitCooldownMs: number;
    };

const keys = [
  "EMAIL_NOTIFICATIONS_ENABLED", "EMAIL_NOTIFICATION_TO", "EMAIL_FROM_ADDRESS", "EMAIL_FROM_NAME",
  "BREVO_DAILY_LIMIT", "RESEND_DAILY_LIMIT",
  "RESEND_MONTHLY_LIMIT", "EMAIL_QUOTA_MARGIN_PERCENT", "EMAIL_PROVIDER_TIMEOUT_MS",
  "EMAIL_CIRCUIT_FAILURE_THRESHOLD", "EMAIL_CIRCUIT_COOLDOWN_MS"
] as const;

export function readEmailEnvironment(environment: Environment = process.env): EmailEnvironment {
  if (environment.EMAIL_NOTIFICATIONS_ENABLED === undefined || environment.EMAIL_NOTIFICATIONS_ENABLED === "false") {
    return { enabled: false };
  }
  const input = Object.fromEntries(keys.map((key) => [key, environment[key]]));
  const parsed = fullEmailEnvironmentSchema.safeParse(input);
  if (!parsed.success) {
    const invalid = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida de e-mail no worker: ${invalid.join(", ")}.`);
  }
  const value = parsed.data;
  const brevoKey = environment.BREVO_API_KEY?.trim();
  const resendKey = environment.RESEND_API_KEY?.trim();
  const brevoResult = brevoKey ? z.string().min(20).max(512).safeParse(brevoKey) : null;
  const resendResult = resendKey ? z.string().regex(/^re_[A-Za-z0-9_-]{10,}$/).max(512).safeParse(resendKey) : null;
  const providerConfigurationIssues: Array<"BREVO" | "RESEND"> = [];
  if (brevoResult && !brevoResult.success) providerConfigurationIssues.push("BREVO");
  if (resendResult && !resendResult.success) providerConfigurationIssues.push("RESEND");
  return {
    enabled: true,
    notificationTo: value.EMAIL_NOTIFICATION_TO,
    fromAddress: value.EMAIL_FROM_ADDRESS,
    fromName: value.EMAIL_FROM_NAME,
    ...(brevoResult?.success ? { brevoApiKey: brevoResult.data } : {}),
    ...(resendResult?.success ? { resendApiKey: resendResult.data } : {}),
    providerConfigurationIssues,
    brevoDailyLimit: value.BREVO_DAILY_LIMIT,
    resendDailyLimit: value.RESEND_DAILY_LIMIT,
    resendMonthlyLimit: value.RESEND_MONTHLY_LIMIT,
    quotaMarginPercent: value.EMAIL_QUOTA_MARGIN_PERCENT,
    providerTimeoutMs: value.EMAIL_PROVIDER_TIMEOUT_MS,
    circuitFailureThreshold: value.EMAIL_CIRCUIT_FAILURE_THRESHOLD,
    circuitCooldownMs: value.EMAIL_CIRCUIT_COOLDOWN_MS
  };
}
