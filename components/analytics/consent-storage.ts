export const COOKIE_CONSENT_STORAGE_KEY = "golden-cookie-consent";

/** Bump this when the analytics purpose or categories materially change. */
export const COOKIE_CONSENT_POLICY_VERSION = "1.0.0";

/** Review this 180-day preference lifetime with the privacy notice owner. */
export const COOKIE_CONSENT_VALIDITY_DAYS = 180;
export const COOKIE_CONSENT_VALIDITY_MS = COOKIE_CONSENT_VALIDITY_DAYS * 24 * 60 * 60 * 1000;

export type CookieConsentPreference = {
  policyVersion: string;
  categories: {
    essential: true;
    analytics: boolean;
  };
  decidedAt: string;
};

export function createCookieConsentPreference(
  analytics: boolean,
  decidedAt = new Date(),
): CookieConsentPreference {
  return {
    policyVersion: COOKIE_CONSENT_POLICY_VERSION,
    categories: { essential: true, analytics },
    decidedAt: decidedAt.toISOString(),
  };
}

export function parseCookieConsentPreference(
  raw: string | null,
  now = Date.now(),
): CookieConsentPreference | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    if (keys.join(",") !== "categories,decidedAt,policyVersion") return null;
    if (record.policyVersion !== COOKIE_CONSENT_POLICY_VERSION) return null;
    if (typeof record.decidedAt !== "string") return null;

    const decidedAt = Date.parse(record.decidedAt);
    if (
      !Number.isFinite(decidedAt) ||
      new Date(decidedAt).toISOString() !== record.decidedAt ||
      decidedAt > now + 5 * 60 * 1000 ||
      now - decidedAt >= COOKIE_CONSENT_VALIDITY_MS
    ) {
      return null;
    }

    if (!record.categories || typeof record.categories !== "object" || Array.isArray(record.categories)) {
      return null;
    }
    const categories = record.categories as Record<string, unknown>;
    if (
      Object.keys(categories).sort().join(",") !== "analytics,essential" ||
      categories.essential !== true ||
      typeof categories.analytics !== "boolean"
    ) {
      return null;
    }

    return {
      policyVersion: COOKIE_CONSENT_POLICY_VERSION,
      categories: { essential: true, analytics: categories.analytics },
      decidedAt: record.decidedAt,
    };
  } catch {
    return null;
  }
}
