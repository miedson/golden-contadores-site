"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  createSafePageContext,
  disableGoogleAnalytics,
  prepareGoogleAnalytics,
  trackClickFromElement,
  trackPageView,
} from "./analytics-events";
import {
  COOKIE_CONSENT_STORAGE_KEY,
  COOKIE_CONSENT_VALIDITY_MS,
  createCookieConsentPreference,
  parseCookieConsentPreference,
  type CookieConsentPreference,
} from "./consent-storage";
import { isGoogleAnalyticsMeasurementId } from "@/src/config/analytics-id";
import { readCloudflareWebAnalyticsToken } from "@/src/config/cloudflare-analytics-token";

type AnalyticsConfiguration = {
  measurementId: string | null;
  cloudflareWebAnalyticsToken: string | null;
} | null;
type PreferencesContextValue = { openPreferences: () => void };

const PreferencesContext = createContext<PreferencesContextValue>({
  openPreferences: () => {},
});

const GOOGLE_TAG_SCRIPT_ID = "golden-google-analytics";
const GOOGLE_TAG_SRC = "https://www.googletagmanager.com/gtag/js";
const CLOUDFLARE_WEB_ANALYTICS_SCRIPT_ID = "golden-cloudflare-web-analytics";
const CLOUDFLARE_WEB_ANALYTICS_SCRIPT_SRC = "https://static.cloudflareinsights.com/beacon.min.js";
const LOCAL_CONSENT_CHANGE_EVENT = "golden:cookie-consent-changed";
const ANALYTICS_BOOTSTRAP_EVENT = "golden:analytics-bootstrap-changed";
const SERVER_CONSENT_SNAPSHOT = "__golden_server_consent_snapshot__";

declare global {
  interface Window {
    __goldenConsentFallback?: string;
    __goldenAnalyticsBootstrapReady?: boolean;
  }
}

function getAnalyticsBootstrapSnapshot() {
  return window.__goldenAnalyticsBootstrapReady === true;
}

function getServerAnalyticsBootstrapSnapshot() {
  return false;
}

function subscribeToAnalyticsBootstrap(onChange: () => void) {
  window.addEventListener(ANALYTICS_BOOTSTRAP_EVENT, onChange);
  return () => window.removeEventListener(ANALYTICS_BOOTSTRAP_EVENT, onChange);
}

function setAnalyticsBootstrapReady(ready: boolean) {
  window.__goldenAnalyticsBootstrapReady = ready;
  window.dispatchEvent(new Event(ANALYTICS_BOOTSTRAP_EVENT));
}

function subscribeToConsentChanges(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== COOKIE_CONSENT_STORAGE_KEY && event.key !== null) return;
    delete window.__goldenConsentFallback;
    const next = parseCookieConsentPreference(event.newValue);
    if (!next?.categories.analytics) {
      disableGoogleAnalytics();
      setAnalyticsBootstrapReady(false);
    }
    onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(LOCAL_CONSENT_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(LOCAL_CONSENT_CHANGE_EVENT, onChange);
  };
}

function getConsentSnapshot() {
  try {
    const stored = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (stored !== null) return stored;
  } catch { /* Fall back to this tab's in-memory decision. */ }
  return window.__goldenConsentFallback ?? "";
}

function getServerConsentSnapshot() {
  return SERVER_CONSENT_SNAPSHOT;
}

async function readRuntimeConfiguration(): Promise<AnalyticsConfiguration> {
  try {
    const response = await fetch("/api/analytics/config", {
      method: "GET",
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const value: unknown = await response.json();
    if (!value || typeof value !== "object") {
      return null;
    }

    const googleAnalytics = "googleAnalytics" in value && value.googleAnalytics &&
      typeof value.googleAnalytics === "object"
      ? value.googleAnalytics
      : null;
    const measurementId = googleAnalytics && "enabled" in googleAnalytics &&
      googleAnalytics.enabled === true && "measurementId" in googleAnalytics &&
      isGoogleAnalyticsMeasurementId(googleAnalytics.measurementId)
      ? googleAnalytics.measurementId
      : null;

    const cloudflareWebAnalytics = "cloudflareWebAnalytics" in value &&
      value.cloudflareWebAnalytics && typeof value.cloudflareWebAnalytics === "object"
      ? value.cloudflareWebAnalytics
      : null;
    const cloudflareWebAnalyticsToken = cloudflareWebAnalytics &&
      "enabled" in cloudflareWebAnalytics && cloudflareWebAnalytics.enabled === true &&
      "token" in cloudflareWebAnalytics
      ? readCloudflareWebAnalyticsToken(cloudflareWebAnalytics.token)
      : null;

    return { measurementId, cloudflareWebAnalyticsToken };
  } catch {
    return null;
  }
}

function currentPageContext(pathname: string, previousPageLocation?: string) {
  return createSafePageContext({
    origin: window.location.origin,
    pathname,
    search: window.location.search,
    referrer: document.referrer,
    ...(previousPageLocation ? { previousPageLocation } : {}),
  });
}

function ConsentBanner({
  onEssentialOnly,
  onAccept,
  onCustomize,
}: {
  onEssentialOnly: () => void;
  onAccept: () => void;
  onCustomize: () => void;
}) {
  return (
    <aside
      className="golden-cookie-banner"
      aria-label="Preferências de cookies"
      aria-describedby="golden-cookie-banner-description"
    >
      <div className="golden-cookie-banner-copy">
        <strong>Privacidade e cookies</strong>
        <p id="golden-cookie-banner-description">
          A análise de visitas é opcional. Escolha se permite o uso do Google Analytics; você pode mudar essa decisão a qualquer momento.
        </p>
      </div>
      <div className="golden-cookie-banner-actions">
        <div className="golden-cookie-choice-row">
          <button type="button" onClick={onEssentialOnly}>Apenas essenciais</button>
          <button type="button" onClick={onAccept}>Aceitar todos</button>
        </div>
        <button className="golden-cookie-customize" type="button" onClick={onCustomize}>
          Personalizar preferências
        </button>
      </div>
    </aside>
  );
}

export function CookiePreferencesLink({ className }: { className?: string }) {
  const { openPreferences } = useContext(PreferencesContext);
  return (
    <a
      className={className}
      href="#preferencias-de-cookies"
      aria-haspopup="dialog"
      onClick={(event) => {
        event.preventDefault();
        openPreferences();
      }}
    >
      Preferências de cookies
    </a>
  );
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const storedConsentRaw = useSyncExternalStore(
    subscribeToConsentChanges,
    getConsentSnapshot,
    getServerConsentSnapshot,
  );
  const bootstrapReady = useSyncExternalStore(
    subscribeToAnalyticsBootstrap,
    getAnalyticsBootstrapSnapshot,
    getServerAnalyticsBootstrapSnapshot,
  );
  const preferenceLoaded = storedConsentRaw !== SERVER_CONSENT_SNAPSHOT;
  const preference = useMemo(
    () => preferenceLoaded ? parseCookieConsentPreference(storedConsentRaw || null) : null,
    [preferenceLoaded, storedConsentRaw],
  );
  const [configuration, setConfiguration] = useState<AnalyticsConfiguration>(null);
  const [configurationLoaded, setConfigurationLoaded] = useState(false);
  const [scriptFailed, setScriptFailed] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [draftAnalytics, setDraftAnalytics] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const dialogTitleRef = useRef<HTMLHeadingElement | null>(null);
  const preferenceRef = useRef<CookieConsentPreference | null>(null);
  const appliedPreferenceRef = useRef<CookieConsentPreference | null>(null);
  const previousPageLocationRef = useRef<string | undefined>(undefined);
  const lastObservedPathnameRef = useRef<string | null>(null);
  const lastPageViewKeyRef = useRef<string | null>(null);

  const measurementId = configuration?.measurementId ?? null;
  const cloudflareWebAnalyticsToken = configuration?.cloudflareWebAnalyticsToken ?? null;
  const analyticsAllowed = Boolean(measurementId && preference?.categories.analytics);
  const showBanner = Boolean(
    configurationLoaded && preferenceLoaded && measurementId && !preference,
  );
  useEffect(() => {
    preferenceRef.current = preference;
  }, [preference]);

  const applyPreference = useCallback((
    next: CookieConsentPreference | null,
    persist = true,
  ) => {
    const wasAllowed = appliedPreferenceRef.current?.categories.analytics === true;
    const willBeAllowed = Boolean(measurementId && next?.categories.analytics);

    if (!willBeAllowed && wasAllowed) {
      disableGoogleAnalytics(measurementId);
      previousPageLocationRef.current = undefined;
      lastPageViewKeyRef.current = null;
      setAnalyticsBootstrapReady(false);
    }
    preferenceRef.current = next;
    appliedPreferenceRef.current = next;
    setDraftAnalytics(Boolean(willBeAllowed));

    if (!persist) return;
    const rawPreference = next ? JSON.stringify(next) : null;
    let persisted = false;
    try {
      if (rawPreference) window.localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, rawPreference);
      else window.localStorage.removeItem(COOKIE_CONSENT_STORAGE_KEY);
      persisted = true;
    } catch { /* The explicit choice remains active in this tab. */ }
    if (persisted) delete window.__goldenConsentFallback;
    else if (rawPreference) window.__goldenConsentFallback = rawPreference;
    else delete window.__goldenConsentFallback;
    window.dispatchEvent(new Event(LOCAL_CONSENT_CHANGE_EVENT));
  }, [measurementId]);

  const savePreference = useCallback((analytics: boolean) => {
    const next = createCookieConsentPreference(Boolean(analytics && measurementId));
    if (next.categories.analytics) setScriptFailed(false);
    applyPreference(next);
    setPreferencesOpen(false);
  }, [applyPreference, measurementId]);

  const openPreferences = useCallback(() => {
    setDraftAnalytics(Boolean(measurementId && preferenceRef.current?.categories.analytics));
    setPreferencesOpen(true);
  }, [measurementId]);

  useEffect(() => {
    let active = true;
    void readRuntimeConfiguration().then((value) => {
      if (!active) return;
      setConfiguration(value);
      setConfigurationLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const previous = appliedPreferenceRef.current;
    if (previous?.categories.analytics && !preference?.categories.analytics) {
      disableGoogleAnalytics(measurementId);
      previousPageLocationRef.current = undefined;
      lastPageViewKeyRef.current = null;
    }
    appliedPreferenceRef.current = preference;
  }, [measurementId, preference]);

  useEffect(() => {
    if (!preferenceLoaded || preference) return;
    disableGoogleAnalytics(measurementId);
    setAnalyticsBootstrapReady(false);
    if (!storedConsentRaw) return;
    try {
      window.localStorage.removeItem(COOKIE_CONSENT_STORAGE_KEY);
      window.dispatchEvent(new Event(LOCAL_CONSENT_CHANGE_EVENT));
    } catch {
      // Invalid or expired data remains ignored when local storage is unavailable.
    }
  }, [measurementId, preference, preferenceLoaded, storedConsentRaw]);

  useEffect(() => {
    if (!preference) return;
    const expiresAt = Date.parse(preference.decidedAt) + COOKIE_CONSENT_VALIDITY_MS;
    let timer = 0;

    const checkExpiry = () => {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        applyPreference(null);
        return;
      }
      timer = window.setTimeout(checkExpiry, Math.min(remaining, 2_000_000_000));
    };
    const checkWhenVisible = () => {
      if (document.visibilityState === "visible") {
        window.clearTimeout(timer);
        checkExpiry();
      }
    };

    checkExpiry();
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [applyPreference, preference]);

  useEffect(() => {
    if (!analyticsAllowed || !measurementId) {
      setAnalyticsBootstrapReady(false);
      return;
    }

    const initialContext = currentPageContext(window.location.pathname);
    prepareGoogleAnalytics(measurementId, initialContext);
    setAnalyticsBootstrapReady(true);
  }, [analyticsAllowed, measurementId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (preferencesOpen && !dialog.open) {
      dialog.showModal();
      dialogTitleRef.current?.focus({ preventScroll: true });
    } else if (!preferencesOpen && dialog.open) {
      dialog.close();
    }
  }, [preferencesOpen]);

  useEffect(() => {
    if (lastObservedPathnameRef.current !== pathname) {
      lastObservedPathnameRef.current = pathname;
      lastPageViewKeyRef.current = null;
    }
    if (!analyticsAllowed || !bootstrapReady) return;

    const pageViewKey = `${preference?.decidedAt ?? "no-consent"}:${pathname}`;
    if (lastPageViewKeyRef.current === pageViewKey) return;
    const context = currentPageContext(pathname, previousPageLocationRef.current);
    lastPageViewKeyRef.current = pageViewKey;
    if (!context) return;

    trackPageView(context);
    previousPageLocationRef.current = context.page_location;
  }, [analyticsAllowed, bootstrapReady, pathname, preference]);

  useEffect(() => {
    const onClick = (event: globalThis.MouseEvent) => {
      if (event.target instanceof Element) trackClickFromElement(event.target);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const onDialogClose = useCallback(() => setPreferencesOpen(false), []);
  const onDialogBackdropClick = useCallback((event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) setPreferencesOpen(false);
  }, []);
  const onDialogCancel = useCallback(() => setPreferencesOpen(false), []);

  const contextValue = { openPreferences };
  const analyticsDescription = measurementId
    ? "Opcional. Permite entender a utilização do site e melhorar a experiência. O Google Analytics só é carregado após sua autorização."
    : "Indisponível neste ambiente. Nenhuma solicitação é enviada ao Google Analytics.";

  return (
    <PreferencesContext.Provider value={contextValue}>
      {cloudflareWebAnalyticsToken ? (
        <Script
          id={CLOUDFLARE_WEB_ANALYTICS_SCRIPT_ID}
          src={CLOUDFLARE_WEB_ANALYTICS_SCRIPT_SRC}
          strategy="afterInteractive"
          type="module"
          data-cf-beacon={JSON.stringify({ token: cloudflareWebAnalyticsToken })}
        />
      ) : null}
      {children}
      {analyticsAllowed && bootstrapReady && !scriptFailed ? (
        <Script
          id={GOOGLE_TAG_SCRIPT_ID}
          src={`${GOOGLE_TAG_SRC}?id=${measurementId}`}
          strategy="afterInteractive"
          onError={() => setScriptFailed(true)}
        />
      ) : null}
      {showBanner ? (
        <ConsentBanner
          onEssentialOnly={() => savePreference(false)}
          onAccept={() => savePreference(true)}
          onCustomize={openPreferences}
        />
      ) : null}
      <dialog
        ref={dialogRef}
        id="preferencias-de-cookies"
        className="golden-cookie-dialog"
        aria-labelledby="golden-cookie-dialog-title"
        onClose={onDialogClose}
        onCancel={onDialogCancel}
        onClick={onDialogBackdropClick}
      >
        <div className="golden-cookie-dialog-content">
          <header className="golden-cookie-dialog-header">
            <div>
              <p className="golden-cookie-eyebrow">Sua privacidade</p>
              <h2 id="golden-cookie-dialog-title" ref={dialogTitleRef} tabIndex={-1}>
                Preferências de cookies
              </h2>
            </div>
            <button
              className="golden-cookie-dialog-close"
              type="button"
              aria-label="Fechar preferências de cookies"
              onClick={() => setPreferencesOpen(false)}
            >
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <p className="golden-cookie-dialog-intro">
            Escolha quais categorias opcionais autoriza. Sua decisão pode ser alterada a qualquer momento pelo rodapé.
          </p>

          <section className="golden-cookie-category" aria-labelledby="golden-cookie-essential-title">
            <div>
              <h3 id="golden-cookie-essential-title">Cookies essenciais</h3>
              <p>
                Necessários quando usados para funcionamento e segurança. O inventário atual não identificou cookies essenciais próprios; a preferência fica no armazenamento local deste navegador.
              </p>
            </div>
            <span className="golden-cookie-always-on">Sempre ativos</span>
          </section>

          <section className="golden-cookie-category" aria-labelledby="golden-cookie-analytics-title">
            <div>
              <h3 id="golden-cookie-analytics-title">Cookies de análise</h3>
              <p>{analyticsDescription}</p>
            </div>
            <label className="golden-cookie-switch">
              <span className="golden-cookie-switch-label">Permitir análise</span>
              <input
                type="checkbox"
                role="switch"
                checked={Boolean(draftAnalytics && measurementId)}
                disabled={!measurementId}
                onChange={(event) => setDraftAnalytics(event.currentTarget.checked)}
              />
              <span className="golden-cookie-switch-track" aria-hidden="true" />
            </label>
          </section>

          <div className="golden-cookie-dialog-actions">
            <button className="golden-cookie-dialog-essential" type="button" onClick={() => savePreference(false)}>
              Apenas essenciais
            </button>
            <button className="golden-cookie-dialog-save" type="button" onClick={() => savePreference(draftAnalytics)}>
              Salvar preferências
            </button>
          </div>
          <p className="golden-cookie-dialog-note">
            A autorização de análise vale por 180 dias ou até você revogá-la. Revogar interrompe novas medições e remove os cookies próprios de Analytics que o site consegue remover; isso não apaga dados já enviados ao Google.
          </p>
        </div>
      </dialog>
    </PreferencesContext.Provider>
  );
}
