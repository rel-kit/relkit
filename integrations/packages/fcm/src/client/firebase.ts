/**
 * Registers this browser by its Firebase installation ID. Firebase deprecated `getToken` and
 * `deleteToken` for this and asks not to mix the two:
 * https://firebase.google.com/docs/cloud-messaging/migrate/tokens-to-fids
 */
import type { MessagePayload, Messaging } from "firebase/messaging";
import type { DeviceAddress, DevicePushEvents, ReceivedPush } from "relkit/notifications/provider";
import type { FirebaseWebConfig } from "./fcm-web.js";

/** An app of its own, so that nothing here touches the application's other use of Firebase. */
const APP_NAME = "relkit-push";

/** Where Firebase registers its service worker when the page names none. */
const WORKER_SCOPE = "/firebase-cloud-messaging-push-scope";

/** The part of `navigator.serviceWorker` read here. */
interface Workers {
  getRegistration(scope: string): Promise<
    | {
        readonly scope: string;
        readonly pushManager: {
          getSubscription(): Promise<{ unsubscribe(): Promise<boolean> } | null>;
        };
      }
    | undefined
  >;
}

/**
 * Gets this browser's address.
 * @param config - The web app's settings.
 * @param vapidKey - The Web Push certificate's public key.
 * @param events - Told about a later address and each push.
 * @returns The installation's address.
 */
export async function register(
  config: FirebaseWebConfig,
  vapidKey: string,
  events: DevicePushEvents,
): Promise<DeviceAddress> {
  const firebase = await import("firebase/messaging");
  const messaging = await connect(config);
  await renewWithoutSubscription(config);
  firebase.onMessage(messaging, (payload) => events.onMessage(receivedPush(payload)));

  return new Promise((resolve, reject) => {
    // Firebase wants the handler before `register`, and calls it for every address after the first:
    // https://firebase.google.com/docs/reference/js/messaging_#onregistered
    firebase.onRegistered(messaging, (fid) => {
      resolve({ kind: "fid", fid });
      events.onAddress({ kind: "fid", fid });
    });
    firebase.register(messaging, { vapidKey }).catch(reject);
  });
}

/**
 * Deletes the registration at Firebase. When Firebase cannot be reached it ends the browser's own
 * push subscription, after which nothing can be delivered either.
 * @param config - The web app's settings.
 */
export async function unregister(config: FirebaseWebConfig): Promise<void> {
  try {
    const firebase = await import("firebase/messaging");
    await firebase.unregister(await connect(config));
  } catch (error) {
    await (await subscription())?.unsubscribe();
    throw error;
  }
}

async function connect(config: FirebaseWebConfig): Promise<Messaging> {
  const [{ initializeApp }, { getMessaging, isSupported }] = await Promise.all([
    import("firebase/app"),
    import("firebase/messaging"),
  ]);
  if (!(await isSupported())) throw new Error("Firebase Messaging does not work in this browser.");
  return getMessaging(initializeApp(config, APP_NAME));
}

/**
 * Firebase takes a registration younger than a week for good without looking at the browser's
 * subscription, so one whose subscription is gone would stay silent. A new installation ID makes it
 * register for real.
 */
async function renewWithoutSubscription(config: FirebaseWebConfig): Promise<void> {
  if ((await subscription()) !== null) return;
  const [{ initializeApp }, { deleteInstallations, getInstallations }] = await Promise.all([
    import("firebase/app"),
    import("firebase/installations"),
  ]);
  await deleteInstallations(getInstallations(initializeApp(config, APP_NAME)));
}

async function subscription() {
  const { serviceWorker } = navigator as unknown as { readonly serviceWorker: Workers };
  const registration = await serviceWorker.getRegistration(WORKER_SCOPE);
  // A worker of the application at "/" answers for this scope too while Firebase has none.
  if (registration?.scope.endsWith(WORKER_SCOPE) !== true) return null;
  return registration.pushManager.getSubscription();
}

function receivedPush({ notification, data = {}, fcmOptions }: MessagePayload): ReceivedPush {
  const { url = fcmOptions?.link, ...values } = data;
  return {
    title: notification?.title ?? "",
    ...(notification?.body === undefined ? {} : { body: notification.body }),
    ...(url === undefined ? {} : { url }),
    data: values,
  };
}
