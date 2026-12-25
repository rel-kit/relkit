import type { DevicePushClient } from "relkit/notifications/provider";

/**
 * The web app's public settings, which Firebase shows under "Project settings" as `firebaseConfig`.
 * A service account's key does not belong here.
 * @example const config: FirebaseWebConfig = { apiKey: "AIza", appId: "1:2:web:3", projectId: "shop", messagingSenderId: "2" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FirebaseWebConfig {
  readonly apiKey: string;
  readonly appId: string;
  readonly projectId: string;
  readonly messagingSenderId: string;
  readonly authDomain?: string;
  readonly databaseURL?: string;
  readonly storageBucket?: string;
  readonly measurementId?: string;
}

/**
 * Options of `fcmWeb()`.
 * @example const options: FcmWebOptions = { firebaseConfig, vapidKey: "BPub", locale: "ar" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmWebOptions {
  /** The web app's settings, copied from the Firebase console. */
  readonly firebaseConfig: FirebaseWebConfig;
  /** The public key under "Project settings", "Cloud Messaging", "Web Push certificates". */
  readonly vapidKey: string;
  /** The language of this browser's pushes; the browser's own when left out. */
  readonly locale?: string;
}

/**
 * Connects `usePush` to Firebase Cloud Messaging. The page needs the service worker
 * `/firebase-messaging-sw.js` at the root of its domain, and HTTPS outside `localhost`:
 * https://firebase.google.com/docs/cloud-messaging/web/get-started. The package `firebase` loads when
 * the user turns pushes on, and on later page loads while they are on.
 *
 * @param options - The web app's public settings and the public key.
 * @returns The browser half for `usePush`.
 * @throws TypeError for a missing setting, and for a service account's key, which is for the server.
 * @example
 * ```ts
 * import { fcmWeb } from "@relkit/fcm/client";
 * // In a component: const push = usePush(api.notifications, firebase);
 * export const firebase = fcmWeb({
 *   firebaseConfig: { apiKey: "AIza", appId: "1:2:web:3", projectId: "shop", messagingSenderId: "2" },
 *   vapidKey: "BPub",
 * });
 * ```
 * @category Integrations
 * @experimental Notifications are Labs and can change in any release.
 */
export function fcmWeb(options: FcmWebOptions): DevicePushClient {
  assertOptions(options);
  const { firebaseConfig, vapidKey, locale } = options;
  const load = () => import("./firebase.js");
  return {
    adapter: "fcm",
    targets: "device",
    ...(locale === undefined ? {} : { locale }),
    isSupported: hasStorage,
    register: async (events) => (await load()).register(firebaseConfig, vapidKey, events),
    unregister: async () => (await load()).unregister(firebaseConfig),
  };
}

/** Firebase keeps the registration in IndexedDB and refuses to start without cookies. */
function hasStorage(): boolean {
  const { cookieEnabled = false } = navigator as { readonly cookieEnabled?: boolean };
  return cookieEnabled && "indexedDB" in globalThis;
}

const REQUIRED = ["apiKey", "appId", "projectId", "messagingSenderId"] as const;

function assertOptions({ firebaseConfig, vapidKey }: FcmWebOptions): void {
  if ("private_key" in firebaseConfig || "privateKey" in firebaseConfig)
    throw new TypeError(
      "FCM firebaseConfig holds a private key. Use the web app's settings; the service account's key stays on the server",
    );
  for (const name of REQUIRED)
    if (typeof firebaseConfig[name] !== "string" || firebaseConfig[name] === "")
      throw new TypeError(`FCM firebaseConfig needs ${name}, as the Firebase console shows it`);
  if (typeof vapidKey !== "string" || vapidKey === "")
    throw new TypeError("FCM vapidKey must be the public key of the Web Push certificate");
}
