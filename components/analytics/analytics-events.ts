import type { ServiceId, SolutionCategoryId } from "@/components/solutions/solution-data";

export const ANALYTICS_EVENT_CATALOG = {
  page_view: "Abertura real de uma rota; âncoras e hashes não geram nova visualização.",
  whatsapp_click: "Intenção de abrir o WhatsApp; não confirma mensagem enviada ou atendimento.",
  contact_open: "Abertura do diálogo de contato.",
  generate_lead: "Solicitação de contato confirmada pelo backend.",
  service_view: "Seleção de uma categoria ou abertura de detalhes de serviço.",
  dentistry_interest: "Abertura de contato pela chamada da seção de Odontologia.",
  app_download_click: "Acesso à página oficial de uma loja de aplicativos.",
  client_portal_click: "Acesso à área do cliente.",
  social_click: "Acesso a uma rede social institucional.",
  google_reviews_click: "Acesso às avaliações institucionais no Google.",
} as const;

export type AnalyticsSourceSection =
  | "header"
  | "hero"
  | "technology"
  | "about"
  | "reviews"
  | "solutions"
  | "dentistry"
  | "contact"
  | "footer"
  | "floating_whatsapp"
  | "contact_dialog";

export type AnalyticsCtaLocation =
  | "header"
  | "hero"
  | "technology"
  | "solutions"
  | "dentistry"
  | "contact_section"
  | "footer"
  | "floating_whatsapp"
  | "header_mobile"
  | "contact_dialog"
  | "google_reviews";

export type AnalyticsPlatform = "whatsapp" | "app_store" | "google_play" | "customer_portal";
export type AnalyticsSocialNetwork = "instagram" | "facebook" | "linkedin";

export type AnalyticsPageContext = {
  page_location: string;
  page_title: string;
  page_referrer: string;
};

export type AnalyticsEventParameters = {
  page_view: AnalyticsPageContext;
  whatsapp_click: {
    source_section: AnalyticsSourceSection;
    cta_location: AnalyticsCtaLocation;
    platform: "whatsapp";
  };
  contact_open: {
    source_section: AnalyticsSourceSection;
    cta_location: AnalyticsCtaLocation;
    service_category?: SolutionCategoryId;
    service_id?: ServiceId;
  };
  generate_lead: {
    source_section: AnalyticsSourceSection;
    cta_location: AnalyticsCtaLocation;
    service_category?: SolutionCategoryId;
    service_id?: ServiceId;
  };
  service_view: {
    source_section: "solutions";
    service_category: SolutionCategoryId;
    service_id?: ServiceId;
  };
  dentistry_interest: {
    source_section: "dentistry";
    cta_location: "dentistry";
  };
  app_download_click: {
    source_section: "technology" | "footer";
    platform: "app_store" | "google_play";
  };
  client_portal_click: {
    source_section: "technology" | "footer";
    platform: "customer_portal";
  };
  social_click: {
    source_section: "header" | "footer";
    social_network: AnalyticsSocialNetwork;
  };
  google_reviews_click: {
    source_section: "reviews";
    cta_location: "google_reviews";
  };
};

type Gtag = (...arguments_: unknown[]) => void;
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: Gtag;
  __goldenAnalyticsAllowed?: boolean;
  __goldenAnalyticsMeasurementId?: string;
};

const CONSENT_DENIED = {
  analytics_storage: "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
} as const;

const CONSENT_ANALYTICS_GRANTED = {
  analytics_storage: "granted",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
} as const;

const GA_COOKIE_PREFIX = "_ga";
const GA_COOKIE_EXPIRES_SECONDS = 180 * 24 * 60 * 60;
const configuredMeasurementIds = new Set<string>();
const reportedLeadKeys = new Set<string>();

const sourceSections = new Set<AnalyticsSourceSection>([
  "header",
  "hero",
  "technology",
  "about",
  "reviews",
  "solutions",
  "dentistry",
  "contact",
  "footer",
  "floating_whatsapp",
  "contact_dialog",
]);

const ctaLocations = new Set<AnalyticsCtaLocation>([
  "header",
  "hero",
  "technology",
  "solutions",
  "dentistry",
  "contact_section",
  "footer",
  "floating_whatsapp",
  "header_mobile",
  "contact_dialog",
  "google_reviews",
]);

const serviceCategories = new Set<SolutionCategoryId>([
  "start",
  "grow",
  "manage",
  "regularize",
]);

const serviceIds = new Set<ServiceId>([
  "tax-analysis",
  "business-opening",
  "tax-planning",
  "tax-benefits",
  "payroll",
  "digital-obligations",
  "income-tax",
  "fiscal-address",
  "mei-migration",
  "company-regularization",
]);

const platforms = new Set<AnalyticsPlatform>([
  "whatsapp",
  "app_store",
  "google_play",
  "customer_portal",
]);

const socialNetworks = new Set<AnalyticsSocialNetwork>([
  "instagram",
  "facebook",
  "linkedin",
]);

function browserWindow(): AnalyticsWindow | null {
  return typeof window === "undefined" ? null : window as AnalyticsWindow;
}

function getGtag(runtime: AnalyticsWindow): Gtag {
  runtime.dataLayer ??= [];
  runtime.gtag ??= (...arguments_: unknown[]) => {
    runtime.dataLayer?.push(arguments_);
  };
  return runtime.gtag;
}

function setGoogleAnalyticsDisabled(measurementId: string, disabled: boolean) {
  const runtime = browserWindow();
  if (!runtime) return;
  (runtime as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = disabled;
}

export function prepareGoogleAnalytics(
  measurementId: string,
  initialPageContext: AnalyticsPageContext | null,
) {
  const runtime = browserWindow();
  if (!runtime) return;

  runtime.__goldenAnalyticsAllowed = true;
  runtime.__goldenAnalyticsMeasurementId = measurementId;
  setGoogleAnalyticsDisabled(measurementId, false);
  const gtag = getGtag(runtime);

  if (!configuredMeasurementIds.has(measurementId)) {
    gtag("consent", "default", CONSENT_DENIED);
    gtag("consent", "update", CONSENT_ANALYTICS_GRANTED);
    gtag("js", new Date());
    if (initialPageContext) gtag("set", initialPageContext);
    gtag("config", measurementId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: GA_COOKIE_EXPIRES_SECONDS,
      ...(initialPageContext ?? {}),
    });
    configuredMeasurementIds.add(measurementId);
    return;
  }

  gtag("consent", "update", CONSENT_ANALYTICS_GRANTED);
}

function removeQueuedMeasurementEvents(runtime: AnalyticsWindow) {
  const queue = runtime.dataLayer;
  if (!Array.isArray(queue)) return;
  const pendingCommands = queue.filter((entry) => {
    if (!entry || typeof entry !== "object") return true;
    const command = (entry as { 0?: unknown })[0];
    return command !== "event";
  });
  queue.splice(0, queue.length, ...pendingCommands);
}

export function removeGoogleAnalyticsCookies() {
  if (typeof document === "undefined" || typeof window === "undefined") return;

  const names = document.cookie
    .split(";")
    .map((cookie) => cookie.split("=", 1)[0]?.trim() ?? "")
    .filter((name) => name === GA_COOKIE_PREFIX || name.startsWith(`${GA_COOKIE_PREFIX}_`));

  const host = window.location.hostname.toLowerCase();
  const domains = host === "goldencontadores.com.br" || host === "www.goldencontadores.com.br"
    ? [undefined, "goldencontadores.com.br", ".goldencontadores.com.br"]
    : [undefined];

  for (const name of names) {
    for (const domain of domains) {
      const domainAttribute = domain ? `; Domain=${domain}` : "";
      document.cookie = `${name}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/${domainAttribute}; SameSite=Lax`;
    }
  }
}

export function disableGoogleAnalytics(measurementId: string | null = null) {
  const runtime = browserWindow();
  if (!runtime) return;

  const wasAllowed = runtime.__goldenAnalyticsAllowed === true;
  const activeMeasurementId = measurementId ?? runtime.__goldenAnalyticsMeasurementId ?? null;
  runtime.__goldenAnalyticsAllowed = false;
  if (activeMeasurementId) setGoogleAnalyticsDisabled(activeMeasurementId, true);
  removeQueuedMeasurementEvents(runtime);
  if (wasAllowed) runtime.gtag?.("consent", "update", CONSENT_DENIED);
  removeGoogleAnalyticsCookies();
}

function hasAnalyticsConsent(): boolean {
  const runtime = browserWindow();
  return runtime !== null && runtime.__goldenAnalyticsAllowed === true && typeof runtime.gtag === "function";
}

export function trackAnalyticsEvent<Name extends keyof AnalyticsEventParameters>(
  name: Name,
  parameters: AnalyticsEventParameters[Name],
): boolean {
  if (!hasAnalyticsConsent()) return false;
  const runtime = browserWindow();
  if (!runtime?.gtag) return false;
  runtime.gtag("event", name, parameters);
  return true;
}

export function trackPageView(context: AnalyticsPageContext) {
  if (!hasAnalyticsConsent()) return false;
  const runtime = browserWindow();
  if (!runtime?.gtag) return false;
  runtime.gtag("set", context);
  return trackAnalyticsEvent("page_view", context);
}

export function trackSuccessfulLead(
  idempotencyKey: string,
  parameters: AnalyticsEventParameters["generate_lead"],
) {
  if (reportedLeadKeys.has(idempotencyKey)) return false;
  if (!trackAnalyticsEvent("generate_lead", parameters)) return false;
  reportedLeadKeys.add(idempotencyKey);
  return true;
}

const SAFE_UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_id",
  "utm_term",
  "utm_content",
] as const;

const SAFE_UTM_VALUE = /^[A-Za-z0-9._~-]{1,100}$/;
const POSSIBLE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isSafeUtmValue(value: string) {
  const digits = value.replace(/\D/g, "");
  return SAFE_UTM_VALUE.test(value) && !POSSIBLE_EMAIL.test(value) && digits.length < 10;
}

function safeReferrerOrigin(referrer: string, siteOrigin: string) {
  if (!referrer) return "";
  try {
    const url = new URL(referrer);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username ||
      url.password
    ) {
      return "";
    }
    return url.origin === siteOrigin ? siteOrigin : url.origin;
  } catch {
    return "";
  }
}

export function createSafePageContext(input: {
  origin: string;
  pathname: string;
  search: string;
  referrer: string;
  previousPageLocation?: string;
}): AnalyticsPageContext | null {
  if (input.pathname !== "/") return null;

  let origin: URL;
  try {
    origin = new URL(input.origin);
  } catch {
    return null;
  }
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.port) return null;

  const location = new URL("/", origin.origin);
  const search = new URLSearchParams(input.search);
  for (const key of SAFE_UTM_KEYS) {
    const values = search.getAll(key);
    const value = values[0];
    if (values.length !== 1 || value === undefined || !isSafeUtmValue(value)) continue;
    location.searchParams.set(key, value);
  }

  return {
    page_location: location.href,
    page_title: "Golden Contadores | Contabilidade para empresas",
    page_referrer: input.previousPageLocation ?? safeReferrerOrigin(input.referrer, origin.origin),
  };
}

function isSourceSection(value: string | undefined): value is AnalyticsSourceSection {
  return value !== undefined && sourceSections.has(value as AnalyticsSourceSection);
}

function isCtaLocation(value: string | undefined): value is AnalyticsCtaLocation {
  return value !== undefined && ctaLocations.has(value as AnalyticsCtaLocation);
}

export function trackClickFromElement(target: Element) {
  const element = target.closest<HTMLElement>("[data-analytics-event]");
  if (!element) return;

  const name = element.dataset.analyticsEvent;
  const sourceSection = element.dataset.analyticsSourceSection;
  const ctaLocation = element.dataset.analyticsCtaLocation;

  if (name === "whatsapp_click" && isSourceSection(sourceSection) && isCtaLocation(ctaLocation)) {
    trackAnalyticsEvent("whatsapp_click", {
      source_section: sourceSection,
      cta_location: ctaLocation,
      platform: "whatsapp",
    });
    return;
  }

  if (name === "app_download_click" && (sourceSection === "technology" || sourceSection === "footer")) {
    const platform = element.dataset.analyticsPlatform;
    if (platform === "app_store" || platform === "google_play") {
      trackAnalyticsEvent("app_download_click", { source_section: sourceSection, platform });
    }
    return;
  }

  if (name === "client_portal_click" && (sourceSection === "technology" || sourceSection === "footer")) {
    trackAnalyticsEvent("client_portal_click", {
      source_section: sourceSection,
      platform: "customer_portal",
    });
    return;
  }

  if (name === "social_click" && (sourceSection === "header" || sourceSection === "footer")) {
    const socialNetwork = element.dataset.analyticsSocialNetwork;
    if (socialNetwork && socialNetworks.has(socialNetwork as AnalyticsSocialNetwork)) {
      trackAnalyticsEvent("social_click", {
        source_section: sourceSection,
        social_network: socialNetwork as AnalyticsSocialNetwork,
      });
    }
    return;
  }

  if (name === "google_reviews_click") {
    trackAnalyticsEvent("google_reviews_click", {
      source_section: "reviews",
      cta_location: "google_reviews",
    });
  }
}
