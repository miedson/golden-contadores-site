import { z } from "zod";

const optionalValue = z.string().trim().transform((value) => value || undefined).optional();
const resourceName = z.string().regex(/^accounts\/[A-Za-z0-9_-]+\/locations\/[A-Za-z0-9_-]+$/);

export const DEFAULT_GOOGLE_REVIEWS_POLICY = Object.freeze({
  intervalHours: 24,
  targetCount: 24,
  placeName: "Golden Contadores"
});

const googleEnvironmentSchema = z.object({
  GOOGLE_REVIEWS_SYNC_ENABLED: z.enum(["true", "false"]).default("false"),
  GOOGLE_BUSINESS_LOCATION_NAME: optionalValue,
  GOOGLE_BUSINESS_CLIENT_ID: optionalValue,
  GOOGLE_BUSINESS_CLIENT_SECRET: optionalValue,
  GOOGLE_BUSINESS_REFRESH_TOKEN: optionalValue
});

export type GoogleReviewsEnvironment =
  | { enabled: false; intervalHours: number }
  | {
      enabled: true;
      intervalHours: number;
      targetCount: number;
      placeName: string;
      locationName: string;
      clientId: string;
      clientSecret: string;
      refreshToken: string;
    };

export function readGoogleReviewsEnvironment(environment: Record<string, string | undefined> = process.env) {
  const result = googleEnvironmentSchema.safeParse(environment);
  if (!result.success) {
    const invalid = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida para avaliações Google: ${invalid.join(", ")}.`);
  }

  const config = result.data;
  if (config.GOOGLE_REVIEWS_SYNC_ENABLED === "false") {
    return { enabled: false as const, intervalHours: DEFAULT_GOOGLE_REVIEWS_POLICY.intervalHours };
  }

  const required = [
    ["GOOGLE_BUSINESS_LOCATION_NAME", config.GOOGLE_BUSINESS_LOCATION_NAME],
    ["GOOGLE_BUSINESS_CLIENT_ID", config.GOOGLE_BUSINESS_CLIENT_ID],
    ["GOOGLE_BUSINESS_CLIENT_SECRET", config.GOOGLE_BUSINESS_CLIENT_SECRET],
    ["GOOGLE_BUSINESS_REFRESH_TOKEN", config.GOOGLE_BUSINESS_REFRESH_TOKEN]
  ].filter(([, value]) => !value).map(([name]) => name);
  if (required.length) {
    throw new Error(`Configuração inválida para avaliações Google: ${required.join(", ")}.`);
  }

  const location = resourceName.safeParse(config.GOOGLE_BUSINESS_LOCATION_NAME);
  if (!location.success) {
    throw new Error("Configuração inválida para avaliações Google: GOOGLE_BUSINESS_LOCATION_NAME.");
  }

  return {
    enabled: true as const,
    ...DEFAULT_GOOGLE_REVIEWS_POLICY,
    locationName: location.data,
    clientId: config.GOOGLE_BUSINESS_CLIENT_ID!,
    clientSecret: config.GOOGLE_BUSINESS_CLIENT_SECRET!,
    refreshToken: config.GOOGLE_BUSINESS_REFRESH_TOKEN!
  };
}
