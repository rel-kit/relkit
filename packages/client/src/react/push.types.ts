import type { PushClient, ReceivedPush } from "relkit/notifications/provider";
import type { ApiMutationRoute } from "../api.types.js";
import type { NotificationsError } from "./notifications.types.js";
import type { RelkitPushError } from "./push-error.js";

/**
 * The routes `usePush` needs with a provider that sends to devices, such as `fcmWeb()`.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface DevicePushRoutes {
  readonly registerDevice: ApiMutationRoute;
  readonly unregisterDevice: ApiMutationRoute;
}

/**
 * The route `usePush` needs with a provider that holds the devices, such as `oneSignalWeb()`.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface UserPushRoutes {
  readonly getPushIdentity: ApiMutationRoute;
}

/**
 * The routes `usePush` needs with one adapter: the notifications service's member of `api`. A route
 * the application did not mount is a type error that names it.
 * @typeParam Adapter - The adapter's browser half.
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushRoutes<Adapter extends PushClient> = Adapter extends { readonly targets: "device" }
  ? DevicePushRoutes
  : UserPushRoutes;

/**
 * What `usePush` calls.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface UsePushOptions {
  /** Called once for each push that arrives while the page is open and the component is mounted. */
  readonly onMessage?: (push: ReceivedPush) => void;
}

/**
 * This browser's pushes as `usePush` returns them.
 * @typeParam Service - The notifications service's member of `api`.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface UsePushResult<Service> {
  /**
   * What the user answered the browser. `default` is no answer yet, and `unsupported` a browser
   * without web push, such as Safari on iOS outside an installed application, and a server.
   */
  readonly permission: "default" | "granted" | "denied" | "unsupported";
  /** Whether the signed-in user's pushes reach this browser. */
  readonly enabled: boolean;
  /**
   * Asks for permission and turns pushes on; call it in a click. Where `permission` is
   * `unsupported` it does nothing. It never rejects.
   */
  readonly enable: () => Promise<void>;
  /** Turns this browser's pushes off. The user's other devices keep theirs. It never rejects. */
  readonly disable: () => Promise<void>;
  /** Why the last change failed, or null. A denied permission is not a failure. */
  readonly error:
    | NotificationsError<Service, "registerDevice" | "unregisterDevice" | "getPushIdentity">
    | RelkitPushError
    | null;
}
