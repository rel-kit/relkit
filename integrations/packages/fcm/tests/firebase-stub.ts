/** Stands in for a browser and the package `firebase`. Nothing is loaded and nothing is sent. */
import { vi } from "vitest";

interface Registration {
  readonly scope: string;
  subscribed: boolean;
}

const none = {
  log: [] as unknown[][],
  supported: true,
  reachable: true,
  /** The installation's ID, a new one after it is deleted. */
  installation: 1,
  registration: undefined as Registration | undefined,
  onRegistered: undefined as ((fid: string) => void) | undefined,
  onMessage: undefined as ((payload: object) => void) | undefined,
};

/** The state of the stubbed SDK and browser. */
export const firebase = { ...none };

/** Starts a test with a browser that never registered. */
export function resetFirebase(): void {
  Object.assign(firebase, none, { log: [] });
  vi.stubGlobal("indexedDB", {});
  vi.stubGlobal("navigator", {
    cookieEnabled: true,
    serviceWorker: {
      getRegistration: async () => {
        const { registration } = firebase;
        if (registration === undefined) return undefined;
        const subscription = {
          unsubscribe: async () => {
            firebase.log.push(["unsubscribe"]);
            registration.subscribed = false;
            return true;
          },
        };
        return {
          scope: registration.scope,
          pushManager: {
            getSubscription: async () => (registration.subscribed ? subscription : null),
          },
        };
      },
    },
  });
}

/** `firebase/app` */
export const app = {
  initializeApp: (config: object, name: string) => ({ config, name }),
};

/** `firebase/installations` */
export const installations = {
  getInstallations: (of: object) => of,
  deleteInstallations: async () => {
    firebase.log.push(["deleteInstallations"]);
    firebase.installation += 1;
  },
};

/** `firebase/messaging`: `register` calls the handler before it resolves, as the SDK does. */
export const messaging = {
  isSupported: async () => firebase.supported,
  getMessaging: (of: object) => of,
  onMessage: (_messaging: object, handler: (payload: object) => void) => {
    firebase.onMessage = handler;
  },
  onRegistered: (_messaging: object, handler: (fid: string) => void) => {
    firebase.onRegistered = handler;
  },
  register: async (of: { readonly name: string }, options: object) => {
    firebase.log.push(["register", of.name, options]);
    if (!firebase.reachable) throw new Error("messaging/fid-registration-failed");
    firebase.registration ??= {
      scope: "https://shop.example/firebase-cloud-messaging-push-scope",
      subscribed: true,
    };
    firebase.registration.subscribed = true;
    firebase.onRegistered!(`fid-${firebase.installation}`);
  },
  unregister: async () => {
    firebase.log.push(["unregister"]);
    if (!firebase.reachable) throw new Error("messaging/fid-unregister-failed");
  },
};
