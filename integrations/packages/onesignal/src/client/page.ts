/** Drives OneSignal's page script, of which a page has one: it starts once and knows one user. */
import type { ReceivedPush, UserPushSession } from "relkit/notifications/provider";
import type { OneSignalBrowser, OneSignalNotification, OneSignalPage } from "./page.types.js";

/** https://documentation.onesignal.com/docs/en/web-sdk-reference#init */
const SCRIPT = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";

/** A token lasts ten minutes, so one refused sooner than this was not refused for its age. */
const RENEWAL_MS = 60_000;

/** OneSignal says that it refused a token beside failing the sign-in, before or after it. */
const REFUSAL_MS = 1_000;

/** The OneSignal app of this page. */
export interface OneSignalApp {
  readonly appId: string;
  /** Where the site serves OneSignal's service worker; the root when undefined. */
  readonly serviceWorkerPath: string | undefined;
}

const browser = globalThis as unknown as OneSignalBrowser;

let opened: { readonly appId: string; readonly page: Promise<OneSignalPage> } | undefined;
let current: { readonly session: UserPushSession; readonly userId: string } | undefined;
let renewedAt = -Infinity;

/**
 * Tells OneSignal who the user is: https://documentation.onesignal.com/docs/en/web-sdk-reference#login-external_id
 * @param app - The OneSignal app.
 * @param locale - The user's language, or undefined for the browser's.
 * @param session - Reads the user's ID and token, and hears of failures and pushes.
 */
export async function signIn(
  app: OneSignalApp,
  locale: string | undefined,
  session: UserPushSession,
): Promise<void> {
  const page = await open(app);
  const { userId, token } = await session.identity();
  const own = { session, userId };
  current = own;
  renewedAt = -Infinity;
  // The promise waits for OneSignal's servers, and with no answer from them it never settles.
  page.login(userId, token).catch((error: unknown) => {
    setTimeout(() => {
      // A token that was refused is renewed, and only a failure of that is one of the user's.
      if (current === own && renewedAt === -Infinity) session.onError(error);
    }, REFUSAL_MS);
  });
  // After `login`, which starts the user's properties afresh.
  if (locale !== undefined) page.User.setLanguage(locale);
}

/**
 * Asks for permission where it is missing and turns this browser's pushes on.
 * @param app - The OneSignal app.
 */
export async function subscribe(app: OneSignalApp): Promise<void> {
  const page = await open(app);
  await page.Notifications.requestPermission();
  // Undoes an earlier `optOut`; without permission it would ask again.
  if (browser.Notification.permission === "granted") await page.User.PushSubscription.optIn();
}

/**
 * Turns this browser's pushes off and keeps the user signed in.
 * @param app - The OneSignal app.
 */
export async function unsubscribe(app: OneSignalApp): Promise<void> {
  await (await open(app)).User.PushSubscription.optOut();
}

/**
 * Takes the user off this browser. OneSignal's script stores the change and sends it again later when
 * its servers cannot be reached.
 * @param app - The OneSignal app.
 */
export async function signOut(app: OneSignalApp): Promise<void> {
  current = undefined;
  await (await open(app)).logout();
}

/** Starts the script once per page; `init` refuses a second call. */
function open(app: OneSignalApp): Promise<OneSignalPage> {
  if (opened !== undefined && opened.appId !== app.appId)
    return Promise.reject(new Error(`This page already uses the OneSignal app ${opened.appId}.`));
  opened ??= { appId: app.appId, page: load(app) };
  return opened.page;
}

function load(app: OneSignalApp): Promise<OneSignalPage> {
  return new Promise((resolve, reject) => {
    browser.OneSignalDeferred ??= [];
    browser.OneSignalDeferred.push(async (page) => {
      try {
        await page.init(initOptions(app));
        listen(page);
        resolve(page);
      } catch (error) {
        reject(error);
      }
    });
    const script = browser.document.createElement("script");
    script.src = SCRIPT;
    script.defer = true;
    script.onerror = () => {
      opened = undefined;
      browser.OneSignalDeferred = [];
      reject(new Error("OneSignal's page script did not load. A content blocker may stop it."));
    };
    browser.document.head.append(script);
  });
}

function listen(page: OneSignalPage): void {
  page.User.addEventListener("userJwtInvalidated", ({ externalId }) => {
    void renew(page, externalId);
  });
  page.Notifications.addEventListener("foregroundWillDisplay", ({ notification }) => {
    current?.session.onMessage(receivedPush(notification));
  });
}

/** Answers a refused token: https://documentation.onesignal.com/docs/en/identity-verification */
async function renew(page: OneSignalPage, externalId: string): Promise<void> {
  if (current === undefined || current.userId !== externalId) return;
  const { session } = current;
  try {
    if (Date.now() - renewedAt < RENEWAL_MS)
      throw new Error("OneSignal refuses new identity tokens. Check the server's identity key.");
    renewedAt = Date.now();
    const { userId, token } = await session.identity();
    if (userId !== externalId) return;
    if (token === undefined)
      throw new Error("OneSignal asks for an identity token, and the server signs none.");
    await page.updateUserJwt(userId, token);
  } catch (error) {
    session.onError(error);
  }
}

/** https://documentation.onesignal.com/docs/en/web-push-custom-code-setup */
function initOptions({ appId, serviceWorkerPath }: OneSignalApp) {
  const isLocal = ["localhost", "127.0.0.1"].includes(browser.location.hostname);
  const path = serviceWorkerPath?.replace(/^\//u, "");
  return {
    appId,
    ...(isLocal ? { allowLocalhostAsSecureOrigin: true } : {}),
    ...(path === undefined
      ? {}
      : {
          serviceWorkerPath: path,
          serviceWorkerParam: { scope: `/${path.slice(0, path.lastIndexOf("/") + 1)}` },
        }),
  };
}

function receivedPush(notification: OneSignalNotification): ReceivedPush {
  const { title = "", body, launchURL, additionalData = {} } = notification;
  const values = Object.entries(additionalData).filter(([, value]) => typeof value === "string");
  return {
    title,
    ...(body === undefined ? {} : { body }),
    ...(launchURL === undefined ? {} : { url: launchURL }),
    data: Object.fromEntries(values),
  };
}
