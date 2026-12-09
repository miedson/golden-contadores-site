export type TurnstileWidgetOptions = {
  sitekey: string;
  action: "contact_request";
  language: "pt-BR";
  size: "flexible";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => boolean;
};

export type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileWidgetOptions) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

export type TurnstileWidgetController = {
  reset: () => void;
  remove: () => void;
};

const SCRIPT_LOAD_TIMEOUT_MS = 15_000;

declare global {
  interface Window {
    turnstile?: TurnstileApi;
    __goldenTurnstileLoad?: Promise<TurnstileApi>;
  }
}

export function loadTurnstileApi(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (window.__goldenTurnstileLoad) return window.__goldenTurnstileLoad;

  const script = document.createElement("script");
  script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
  script.async = true;
  script.defer = true;
  script.dataset.goldenTurnstile = "true";

  let loadPromise: Promise<TurnstileApi>;
  let loadDeadline: ReturnType<typeof setTimeout> | undefined;
  loadPromise = new Promise<TurnstileApi>((resolve, reject) => {
    loadDeadline = setTimeout(() => reject(new Error("Turnstile script load timed out.")), SCRIPT_LOAD_TIMEOUT_MS);
    script.onload = () => {
      if (loadDeadline !== undefined) clearTimeout(loadDeadline);
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error("Turnstile is unavailable."));
    };
    script.onerror = () => {
      if (loadDeadline !== undefined) clearTimeout(loadDeadline);
      reject(new Error("Turnstile could not load."));
    };
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    if (loadDeadline !== undefined) clearTimeout(loadDeadline);
    if (window.__goldenTurnstileLoad === loadPromise) {
      delete window.__goldenTurnstileLoad;
      script.remove();
    }
    throw error;
  });

  window.__goldenTurnstileLoad = loadPromise;
  return loadPromise;
}

export function createTurnstileWidget(
  api: TurnstileApi,
  container: HTMLElement,
  options: TurnstileWidgetOptions
): TurnstileWidgetController {
  let active = true;
  const widgetId = api.render(container, {
    ...options,
    callback: (token) => {
      if (active) options.callback(token);
    },
    "expired-callback": () => {
      if (active) options["expired-callback"]();
    },
    "error-callback": () => {
      if (!active) return false;
      return options["error-callback"]();
    }
  });

  if (typeof widgetId !== "string" || !widgetId) {
    active = false;
    throw new Error("Turnstile did not return a widget identifier.");
  }

  return {
    reset() {
      if (active) api.reset(widgetId);
    },
    remove() {
      if (!active) return;
      active = false;
      api.remove(widgetId);
    }
  };
}
