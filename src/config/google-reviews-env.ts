import { z } from "zod";

const optionalValue = z.string().trim().transform((value) => value || undefined).optional();

const baseSchema = z.object({
  GOOGLE_REVIEWS_SYNC_ENABLED: z.enum(["true", "false"]).default("false"),
  GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS: z.coerce.number().int().min(6).max(168).default(24),
  GOOGLE_REVIEWS_TARGET_COUNT: z.coerce.number().int().min(1).max(24).default(24),
  GOOGLE_PLACE_NAME: optionalValue,
  GOOGLE_BUSINESS_ACCOUNT_ID: optionalValue,
  GOOGLE_BUSINESS_ACCOUNT_NAME: optionalValue,
  GOOGLE_BUSINESS_LOCATION_ID: optionalValue,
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
      placeName?: string;
      accountName: string;
      locationName: string;
      clientId: string;
      clientSecret: string;
      refreshToken: string;
    };

export function readGoogleReviewsEnvironment(environment: Record<string, string | undefined> = process.env): GoogleReviewsEnvironment {
  const keys = [
    "GOOGLE_REVIEWS_SYNC_ENABLED",
    "GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS",
    "GOOGLE_REVIEWS_TARGET_COUNT",
    "GOOGLE_PLACE_NAME",
    "GOOGLE_BUSINESS_ACCOUNT_ID",
    "GOOGLE_BUSINESS_ACCOUNT_NAME",
    "GOOGLE_BUSINESS_LOCATION_ID",
    "GOOGLE_BUSINESS_LOCATION_NAME",
    "GOOGLE_BUSINESS_CLIENT_ID",
    "GOOGLE_BUSINESS_CLIENT_SECRET",
    "GOOGLE_BUSINESS_REFRESH_TOKEN"
  ] as const;
  const input = Object.fromEntries(keys.map((key) => [key, environment[key]]));
  const result = baseSchema.safeParse(input);

  if (!result.success) {
    const invalid = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new Error(`Configuração inválida para avaliações Google: ${invalid.join(", ")}.`);
  }

  const config = result.data;
  if (config.GOOGLE_REVIEWS_SYNC_ENABLED === "false") {
    return { enabled: false, intervalHours: config.GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS };
  }

  const required = [
    ["GOOGLE_BUSINESS_CLIENT_ID", config.GOOGLE_BUSINESS_CLIENT_ID],
    ["GOOGLE_BUSINESS_CLIENT_SECRET", config.GOOGLE_BUSINESS_CLIENT_SECRET],
    ["GOOGLE_BUSINESS_REFRESH_TOKEN", config.GOOGLE_BUSINESS_REFRESH_TOKEN]
  ].filter(([, value]) => !value).map(([name]) => name);

  if (required.length) {
    throw new Error(`Configuração inválida para avaliações Google: ${required.join(", ")}.`);
  }

  const identifierPattern = /^[A-Za-z0-9_-]+$/;
  const accountFromName = config.GOOGLE_BUSINESS_ACCOUNT_NAME?.match(/^accounts\/([A-Za-z0-9_-]+)$/)?.[1];
  const locationMatch = config.GOOGLE_BUSINESS_LOCATION_NAME?.match(/^accounts\/([A-Za-z0-9_-]+)\/locations\/([A-Za-z0-9_-]+)$/);
  if (
    (config.GOOGLE_BUSINESS_ACCOUNT_ID && !identifierPattern.test(config.GOOGLE_BUSINESS_ACCOUNT_ID))
    || (config.GOOGLE_BUSINESS_LOCATION_ID && !identifierPattern.test(config.GOOGLE_BUSINESS_LOCATION_ID))
    || (config.GOOGLE_BUSINESS_ACCOUNT_NAME && !accountFromName)
    || (config.GOOGLE_BUSINESS_LOCATION_NAME && !locationMatch)
    || (config.GOOGLE_BUSINESS_ACCOUNT_ID && accountFromName && accountFromName !== config.GOOGLE_BUSINESS_ACCOUNT_ID)
    || (config.GOOGLE_BUSINESS_LOCATION_ID && locationMatch && locationMatch[2] !== config.GOOGLE_BUSINESS_LOCATION_ID)
  ) {
    throw new Error("Configuração inválida para avaliações Google: identificadores da conta/localização.");
  }

  const accountName = config.GOOGLE_BUSINESS_ACCOUNT_NAME
    ?? (config.GOOGLE_BUSINESS_ACCOUNT_ID ? `accounts/${config.GOOGLE_BUSINESS_ACCOUNT_ID}` : undefined);
  const locationName = config.GOOGLE_BUSINESS_LOCATION_NAME
    ?? (accountName && config.GOOGLE_BUSINESS_LOCATION_ID
      ? `${accountName}/locations/${config.GOOGLE_BUSINESS_LOCATION_ID}`
      : undefined);
  if (!accountName || !locationName || !locationName.startsWith(`${accountName}/locations/`)) {
    throw new Error("Configuração inválida para avaliações Google: informe a conta e a localização existentes.");
  }

  return {
    enabled: true,
    intervalHours: config.GOOGLE_REVIEWS_SYNC_INTERVAL_HOURS,
    targetCount: config.GOOGLE_REVIEWS_TARGET_COUNT,
    ...(config.GOOGLE_PLACE_NAME ? { placeName: config.GOOGLE_PLACE_NAME } : {}),
    accountName,
    locationName,
    clientId: config.GOOGLE_BUSINESS_CLIENT_ID!,
    clientSecret: config.GOOGLE_BUSINESS_CLIENT_SECRET!,
    refreshToken: config.GOOGLE_BUSINESS_REFRESH_TOKEN!
  };
}
