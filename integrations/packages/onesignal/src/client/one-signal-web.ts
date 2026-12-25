import type { UserPushClient } from "relkit/notifications/provider";
import { APP_ID } from "../app-id.js";
import { signIn, signOut, subscribe, unsubscribe } from "./page.js";

/**
 * Options of `oneSignalWeb()`.
 * @example const options: OneSignalWebOptions = { appId: "d290f1ee-6c54-4b01-90e6-d701748f0851", locale: "ar" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface OneSignalWebOptions {
  /** The app's ID, which is no secret; the same as the server's `ONESIGNAL_APP_ID`. */
  readonly appId: string;
  /** The user's language, by which OneSignal picks a push's text; the browser's when left out. */
  readonly locale?: string;
  /** The key of the `providers.push` entry. Needed only with two `onesignal()` entries. */
  readonly connection?: string;
  /** Where the site serves `OneSignalSDKWorker.js`, such as `/push/OneSignalSDKWorker.js` for a site
   * with a service worker of its own at `/`; the root when left out. */
  readonly serviceWorkerPath?: string;
}

/**
 * Connects `usePush` to OneSignal. The page needs OneSignal's service worker file, and the prompts in
 * OneSignal's dashboard turned off: https://documentation.onesignal.com/docs/en/web-push-custom-code-setup.
 * OneSignal's page script loads as soon as a user is signed in, since the browser signs in to
 * OneSignal before it asks for permission. An application that loads the script itself cannot use
 * this beside it.
 *
 * @param options - The app and the user's language.
 * @returns The browser half for `usePush`.
 * @throws TypeError for an `appId` that is not a UUID.
 * @example
 * ```ts
 * import { oneSignalWeb } from "@relkit/onesignal/client";
 * // In a component: const push = usePush(api.notifications, oneSignal);
 * export const oneSignal = oneSignalWeb({
 *   appId: "d290f1ee-6c54-4b01-90e6-d701748f0851",
 *   locale: "ar",
 * });
 * ```
 * @category Integrations
 * @experimental Notifications are Labs and can change in any release.
 */
export function oneSignalWeb(options: OneSignalWebOptions): UserPushClient {
  const { appId, locale, connection, serviceWorkerPath } = options;
  if (typeof appId !== "string" || !APP_ID.test(appId))
    throw new TypeError("OneSignal appId must be the app's UUID");
  const app = { appId, serviceWorkerPath };
  return {
    adapter: "onesignal",
    targets: "user",
    ...(connection === undefined ? {} : { connection }),
    isSupported: canLoad,
    signIn: (session) => signIn(app, locale, session),
    subscribe: () => subscribe(app),
    unsubscribe: () => unsubscribe(app),
    signOut: () => signOut(app),
  };
}

/** The test OneSignal's page script makes before it starts; without this it never answers. */
function canLoad(): boolean {
  const { PushSubscriptionOptions: options } = globalThis as {
    readonly PushSubscriptionOptions?: { readonly prototype: object };
  };
  return options !== undefined && "applicationServerKey" in options.prototype;
}
