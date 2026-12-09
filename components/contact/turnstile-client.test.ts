import assert from "node:assert/strict";
import test from "node:test";
import {
  createTurnstileWidget,
  loadTurnstileApi,
  type TurnstileApi
} from "./turnstile-client";

type MockScript = {
  src: string;
  async: boolean;
  defer: boolean;
  dataset: Record<string, string>;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  removed: boolean;
  remove: () => void;
};

function installBrowserMocks() {
  const scripts: MockScript[] = [];
  const mockWindow: { turnstile?: TurnstileApi; __goldenTurnstileLoad?: Promise<TurnstileApi> } = {};
  const mockDocument = {
    createElement() {
      const script: MockScript = {
        src: "",
        async: false,
        defer: false,
        dataset: {},
        onload: null,
        onerror: null,
        removed: false,
        remove() {
          script.removed = true;
        }
      };
      scripts.push(script);
      return script;
    },
    head: {
      appendChild() {
        return null;
      }
    }
  };
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "window", { configurable: true, value: mockWindow });
  Object.defineProperty(globalThis, "document", { configurable: true, value: mockDocument });

  return {
    mockWindow,
    scripts,
    restore() {
      if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
      else Reflect.deleteProperty(globalThis, "window");
      if (previousDocument) Object.defineProperty(globalThis, "document", previousDocument);
      else Reflect.deleteProperty(globalThis, "document");
    }
  };
}

test("Turnstile script loading is shared, lazy, and retryable after a load failure", async () => {
  const browser = installBrowserMocks();
  const api = {
    render: () => "widget",
    reset: () => undefined,
    remove: () => undefined
  } satisfies TurnstileApi;

  try {
    browser.mockWindow.turnstile = api;
    assert.equal(await loadTurnstileApi(), api);
    assert.equal(browser.scripts.length, 0, "an already available API must not inject a script");

    delete browser.mockWindow.turnstile;
    const firstLoad = loadTurnstileApi();
    const joinedLoad = loadTurnstileApi();
    assert.equal(joinedLoad, firstLoad);
    assert.equal(browser.scripts.length, 1, "concurrent callers must share one script");
    assert.equal(browser.scripts[0].src, "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit");

    browser.mockWindow.turnstile = api;
    browser.scripts[0].onload?.();
    assert.deepEqual(await Promise.all([firstLoad, joinedLoad]), [api, api]);
    assert.equal(await loadTurnstileApi(), api);
    assert.equal(browser.scripts.length, 1, "reopening must reuse the loaded API");
  } finally {
    browser.restore();
  }
});

test("a failed script attempt is removed and can be retried", async () => {
  const browser = installBrowserMocks();
  const api = {
    render: () => "widget",
    reset: () => undefined,
    remove: () => undefined
  } satisfies TurnstileApi;

  try {
    const failedLoad = loadTurnstileApi();
    browser.scripts[0].onerror?.();
    await assert.rejects(failedLoad, /could not load/u);
    assert.equal(browser.scripts[0].removed, true);

    const retriedLoad = loadTurnstileApi();
    assert.equal(browser.scripts.length, 2, "a user retry may replace the failed script attempt");
    browser.mockWindow.turnstile = api;
    browser.scripts[1].onload?.();
    assert.equal(await retriedLoad, api);
  } finally {
    browser.restore();
  }
});

test("removed widget callbacks are inert and reset/remove target their own instance", () => {
  const callbacks: Array<{
    callback: (token: string) => void;
    expired: () => void;
    error: () => boolean;
  }> = [];
  const resets: string[] = [];
  const removals: string[] = [];
  let nextId = 0;
  const api: TurnstileApi = {
    render(_container, options) {
      callbacks.push({
        callback: options.callback,
        expired: options["expired-callback"],
        error: options["error-callback"]
      });
      nextId += 1;
      return `widget-${nextId}`;
    },
    reset(widgetId) {
      resets.push(widgetId);
    },
    remove(widgetId) {
      removals.push(widgetId);
    }
  };
  const container = {} as HTMLElement;
  const received: string[] = [];
  const options = {
    sitekey: "test-site-key",
    action: "contact_request",
    language: "pt-BR",
    size: "flexible",
    callback: (token: string) => received.push(token),
    "expired-callback": () => received.push("expired"),
    "error-callback": () => {
      received.push("error");
      return false;
    }
  } as const;

  const firstWidget = createTurnstileWidget(api, container, options);
  firstWidget.reset();
  firstWidget.remove();
  firstWidget.remove();
  callbacks[0].callback("stale-token");
  callbacks[0].expired();
  assert.equal(callbacks[0].error(), false);
  assert.deepEqual(resets, ["widget-1"]);
  assert.deepEqual(removals, ["widget-1"]);
  assert.deepEqual(received, []);

  const secondWidget = createTurnstileWidget(api, container, options);
  callbacks[1].callback("fresh-token");
  secondWidget.remove();
  callbacks[0].callback("stale-token-after-remount");
  assert.deepEqual(received, ["fresh-token"]);
  assert.deepEqual(removals, ["widget-1", "widget-2"]);

  const thirdWidget = createTurnstileWidget(api, container, options);
  callbacks[2].callback("third-token");
  thirdWidget.remove();
  assert.deepEqual(received, ["fresh-token", "third-token"]);
  assert.deepEqual(removals, ["widget-1", "widget-2", "widget-3"]);
});
