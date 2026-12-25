/** Stands in for a browser and OneSignal's page script. Nothing is loaded and nothing is sent. */
import { vi } from "vitest";
import type { OneSignalNotification, OneSignalPage } from "../src/client/page.types.js";

/** The page's script as OneSignal documents it, with its calls in order. */
export function oneSignalPage(hostname = "shop.example") {
  const scripts: { src: string; defer: boolean; onerror: (() => void) | null }[] = [];
  const listeners: Record<string, (event: never) => void> = {};
  const page = {
    log: [] as unknown[][],
    scripts,
    /** What `login` answers; by default the servers never do. */
    login: new Promise<void>(() => undefined),
    permission: "default",
    /** Runs what the page queued, as the loaded script does. */
    run: async () => {
      const queued = (globalThis as { OneSignalDeferred?: ((page: OneSignalPage) => void)[] })
        .OneSignalDeferred;
      for (const callback of queued ?? []) await callback(sdk);
    },
    refuseToken: (externalId: string) => listeners.userJwtInvalidated!({ externalId } as never),
    push: (notification: OneSignalNotification) =>
      listeners.foregroundWillDisplay!({ notification } as never),
  };
  const call =
    (name: string, answer?: () => Promise<void>) =>
    async (...values: unknown[]): Promise<void> => {
      page.log.push([name, ...values]);
      await answer?.();
    };
  const listen = (event: string, listener: (event: never) => void) => {
    listeners[event] = listener;
  };
  const sdk: OneSignalPage = {
    init: call("init"),
    login: call("login", () => page.login),
    logout: call("logout"),
    updateUserJwt: call("updateUserJwt"),
    User: {
      setLanguage: (language) => void page.log.push(["setLanguage", language]),
      addEventListener: listen,
      PushSubscription: { optIn: call("optIn"), optOut: call("optOut") },
    },
    Notifications: { requestPermission: call("requestPermission"), addEventListener: listen },
  };
  vi.stubGlobal("OneSignalDeferred", undefined);
  vi.stubGlobal("location", { hostname });
  vi.stubGlobal("Notification", {
    get permission() {
      return page.permission;
    },
  });
  vi.stubGlobal("document", {
    createElement: () => ({ src: "", defer: false, onerror: null }),
    head: { append: (script: (typeof scripts)[number]) => scripts.push(script) },
  });
  vi.stubGlobal(
    "PushSubscriptionOptions",
    class {
      get applicationServerKey() {
        return null;
      }
    },
  );
  return page;
}
