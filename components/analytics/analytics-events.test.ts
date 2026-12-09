import assert from "node:assert/strict";
import test from "node:test";
import {
  ANALYTICS_EVENT_CATALOG,
  createSafePageContext,
  disableGoogleAnalytics,
  prepareGoogleAnalytics,
  trackAnalyticsEvent,
  trackClickFromElement,
  trackPageView,
  trackSuccessfulLead,
} from "./analytics-events";

test("page location retains only safe, approved UTM fields", () => {
  const context = createSafePageContext({
    origin: "https://goldencontadores.com.br",
    pathname: "/",
    search: "?utm_source=instagram&utm_medium=social&utm_campaign=dezembro_2026&utm_term=5598981790800&utm_content=ana%40example.com&email=lead%40example.com&phone=5598981790800",
    referrer: "https://search.example/results?q=person%40example.com",
  });

  assert.ok(context);
  const location = new URL(context.page_location);
  assert.deepEqual([...location.searchParams.keys()], [
    "utm_source",
    "utm_medium",
    "utm_campaign",
  ]);
  assert.equal(location.searchParams.get("utm_source"), "instagram");
  assert.equal(context.page_title, "Golden Contadores | Contabilidade para empresas");
  assert.equal(context.page_referrer, "https://search.example");
  assert.equal(context.page_location.includes("person"), false);
  assert.equal(context.page_location.includes("5598981790800"), false);
});

test("same-origin referrers lose paths and query strings and anchors are not page paths", () => {
  const context = createSafePageContext({
    origin: "https://goldencontadores.com.br",
    pathname: "/",
    search: "",
    referrer: "https://goldencontadores.com.br/?email=lead%40example.com#contato",
  });
  assert.equal(context?.page_referrer, "https://goldencontadores.com.br");
  assert.equal(context?.page_location, "https://goldencontadores.com.br/");
  assert.equal(createSafePageContext({
    origin: "https://goldencontadores.com.br",
    pathname: "/#solucoes",
    search: "",
    referrer: "",
  }), null);
  assert.equal(createSafePageContext({
    origin: "https://goldencontadores.com.br",
    pathname: "/cliente/12345678901",
    search: "",
    referrer: "",
  }), null);
});

test("the documented event catalog contains only the requested commercial events", () => {
  assert.deepEqual(Object.keys(ANALYTICS_EVENT_CATALOG).sort(), [
    "app_download_click",
    "client_portal_click",
    "contact_open",
    "dentistry_interest",
    "generate_lead",
    "google_reviews_click",
    "page_view",
    "service_view",
    "social_click",
    "whatsapp_click",
  ]);
});

test("tracking is silent before consent and stops after revocation without sending lead identifiers", () => {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const priorDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const cookieWrites: string[] = [];
  const runtime = {
    location: {
      hostname: "goldencontadores.com.br",
      origin: "https://goldencontadores.com.br",
    },
    dataLayer: [] as unknown[],
    dispatchEvent: () => true,
  };
  const documentMock = {};
  Object.defineProperty(documentMock, "cookie", {
    configurable: true,
    get: () => "_ga=existing; _ga_GTEST123456=existing",
    set: (value: string) => cookieWrites.push(value),
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: runtime,
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: documentMock,
  });

  try {
    const measurementId = "G-TEST123456";
    const page = {
      page_location: "https://goldencontadores.com.br/",
      page_title: "Golden Contadores | Contabilidade para empresas",
      page_referrer: "",
    };
    const whatsapp = {
      source_section: "footer",
      cta_location: "footer",
      platform: "whatsapp",
    } as const;
    const lead = {
      source_section: "hero",
      cta_location: "hero",
    } as const;

    assert.equal(trackAnalyticsEvent("whatsapp_click", whatsapp), false);
    assert.deepEqual(runtime.dataLayer, []);

    prepareGoogleAnalytics(measurementId, page);
    const calls = runtime.dataLayer as IArguments[];
    const command = (entry: IArguments) => Array.from(entry);
    const queuedCalls = () => calls.map(command);
    assert.equal(Object.prototype.toString.call(calls[0]), "[object Arguments]");
    assert.deepEqual(queuedCalls().slice(0, 5).map((call) => call[0]), [
      "consent",
      "consent",
      "js",
      "set",
      "config",
    ]);
    assert.deepEqual(command(calls[0]!).slice(0, 2), ["consent", "default"]);
    assert.deepEqual(command(calls[0]!)[2], {
      analytics_storage: "denied",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    assert.deepEqual(queuedCalls()[1]?.slice(0, 2), ["consent", "update"]);
    assert.deepEqual(queuedCalls()[1]?.[2], {
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
    });
    assert.deepEqual(queuedCalls().find((call) => call[0] === "config")?.[2], {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_expires: 180 * 24 * 60 * 60,
      ...page,
    });

    assert.equal(trackPageView(page), true);
    assert.equal(trackAnalyticsEvent("whatsapp_click", whatsapp), true);
    const leadKey = "synthetic-idempotency-key-never-sent";
    assert.equal(trackSuccessfulLead(leadKey, lead), true);
    assert.equal(trackSuccessfulLead(leadKey, lead), false);
    assert.equal(JSON.stringify(runtime.dataLayer).includes(leadKey), false);

    disableGoogleAnalytics(measurementId);
    assert.equal((runtime as Record<string, unknown>)[`ga-disable-${measurementId}`], true);
    assert.equal(trackAnalyticsEvent("whatsapp_click", whatsapp), false);
    assert.equal(
      queuedCalls().some((call) => call[0] === "event"),
      false,
    );
    assert.ok(cookieWrites.some((value) => value.startsWith("_ga=; Max-Age=0")));
    assert.ok(cookieWrites.some((value) => value.startsWith("_ga_GTEST123456=; Max-Age=0")));

    prepareGoogleAnalytics(measurementId, page);
    assert.equal((runtime as Record<string, unknown>)[`ga-disable-${measurementId}`], false);
    assert.equal(trackAnalyticsEvent("whatsapp_click", whatsapp), true);
    assert.equal(
      queuedCalls().filter((call) => call[0] === "config").length,
      1,
    );
  } finally {
    if (priorWindow) Object.defineProperty(globalThis, "window", priorWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (priorDocument) Object.defineProperty(globalThis, "document", priorDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("click tracking emits only fixed commercial parameters from approved data attributes", () => {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const calls: unknown[][] = [];
  const runtime = {
    __goldenAnalyticsAllowed: true,
    gtag: (...arguments_: unknown[]) => calls.push(arguments_),
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: runtime });

  try {
    const makeTarget = (dataset: Record<string, string>) => ({
      dataset,
      closest: () => ({ dataset }),
    }) as unknown as Element;
    const clickTargets: Record<string, string>[] = [
      {
        analyticsEvent: "client_portal_click",
        analyticsSourceSection: "technology",
        href: "https://passport.nibo.com.br/Account/Login?email=visitor@example.invalid",
      },
      {
        analyticsEvent: "social_click",
        analyticsSourceSection: "footer",
        analyticsSocialNetwork: "linkedin",
        href: "https://linkedin.com/company/golden?phone=98999991234",
      },
      {
        analyticsEvent: "google_reviews_click",
        href: "https://maps.google.com/?query=visitor@example.invalid",
      },
    ];
    for (const dataset of clickTargets) {
      trackClickFromElement(makeTarget(dataset));
    }

    assert.deepEqual(calls.map((call) => call.slice(0, 3)), [
      ["event", "client_portal_click", { source_section: "technology", platform: "customer_portal" }],
      ["event", "social_click", { source_section: "footer", social_network: "linkedin" }],
      ["event", "google_reviews_click", { source_section: "reviews", cta_location: "google_reviews" }],
    ]);

    trackClickFromElement(makeTarget({
      analyticsEvent: "social_click",
      analyticsSourceSection: "footer",
      analyticsSocialNetwork: "visitor@example.invalid",
    }));
    trackClickFromElement(makeTarget({
      analyticsEvent: "whatsapp_click",
      analyticsSourceSection: "untrusted",
      analyticsCtaLocation: "footer",
    }));
    assert.equal(calls.length, 3, "unknown values do not become event parameters");
    assert.equal(JSON.stringify(calls).includes("example.invalid"), false);
    assert.equal(JSON.stringify(calls).includes("98999991234"), false);
  } finally {
    if (priorWindow) Object.defineProperty(globalThis, "window", priorWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
