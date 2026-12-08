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

export type EmailPolicy = {
  fromName: string;
  brevoDailyLimit: number;
  resendDailyLimit: number;
  resendMonthlyLimit: number;
  quotaMarginPercent: number;
  providerTimeoutMs: number;
  circuitFailureThreshold: number;
  circuitCooldownMs: number;
};

export const DEFAULT_EMAIL_POLICY: Readonly<EmailPolicy> = Object.freeze({
  fromName: "Golden Contadores",
  brevoDailyLimit: 300,
  resendDailyLimit: 100,
  resendMonthlyLimit: 3000,
  quotaMarginPercent: 10,
  providerTimeoutMs: 10_000,
  circuitFailureThreshold: 5,
  circuitCooldownMs: 300_000
});

const fullEmailEnvironmentSchema = z.object({
  EMAIL_NOTIFICATION_TO: recipients,
  EMAIL_FROM_ADDRESS: z.string().email().max(254)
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

export function readEmailEnvironment(
  environment: Environment = process.env,
  policyOverrides: Partial<EmailPolicy> = {}
): EmailEnvironment {
  if (environment.EMAIL_NOTIFICATIONS_ENABLED === undefined || environment.EMAIL_NOTIFICATIONS_ENABLED === "false") {
    return { enabled: false };
  }
  const parsed = fullEmailEnvironmentSchema.safeParse(environment);
  if (!parsed.success) {
    const invalid = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida de e-mail no worker: ${invalid.join(", ")}.`);
  }
  const value = parsed.data;
  const brevoKey = environment.BREVO_API_KEY?.trim();
  const resendKey = environment.RESEND_API_KEY?.trim();
  const brevoResult = brevoKey ? z.string().min(20).max(512).safeParse(brevoKey) : null;
  const resendResult = resendKey ? z.string().regex(/^re_[A-Za-z0-9_-]{10,}$/).max(512).safeParse(resendKey) : null;
  const policy = { ...DEFAULT_EMAIL_POLICY, ...policyOverrides };
  const providerConfigurationIssues: Array<"BREVO" | "RESEND"> = [];
  if (brevoResult && !brevoResult.success) providerConfigurationIssues.push("BREVO");
  if (resendResult && !resendResult.success) providerConfigurationIssues.push("RESEND");
  return {
    enabled: true,
    notificationTo: value.EMAIL_NOTIFICATION_TO,
    fromAddress: value.EMAIL_FROM_ADDRESS,
    ...policy,
    ...(brevoResult?.success ? { brevoApiKey: brevoResult.data } : {}),
    ...(resendResult?.success ? { resendApiKey: resendResult.data } : {}),
    providerConfigurationIssues
  };
}
