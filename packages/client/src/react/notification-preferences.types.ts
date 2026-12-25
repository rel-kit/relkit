import type { ApiMutationRoute, ApiRoute } from "../api.types.js";
import type { ClientRouteContract } from "../index.types.js";
import type { NotificationsError } from "./notifications.types.js";

/**
 * One channel of a notification, as the user has it.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationChannelChoice {
  readonly enabled: boolean;
  /** False when the notification is required, so the user cannot turn it off. */
  readonly changeable: boolean;
}

/**
 * What the user chose for one notification. A channel it does not use is left out.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationPreference {
  /** The notification's name, such as `orders.orderShipped`. */
  readonly notification: string;
  readonly title?: string | undefined;
  readonly description?: string | undefined;
  readonly channels: {
    readonly inbox?: NotificationChannelChoice | undefined;
    readonly push?: NotificationChannelChoice | undefined;
  };
}

/**
 * The routes `useNotificationPreferences` needs: the notifications service's member of `api`. A
 * route the application did not mount is a type error that names it.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationPreferencesRoutes {
  readonly getPreferences: ApiRoute<
    ClientRouteContract<
      unknown,
      { readonly notifications: readonly NotificationPreference[] },
      unknown
    > & { readonly operation: "query" }
  >;
  readonly setPreference: ApiMutationRoute;
}

/**
 * The user's choices as `useNotificationPreferences` returns them.
 * @typeParam Service - The notifications service's member of `api`.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface UseNotificationPreferencesResult<Service> {
  readonly notifications: readonly NotificationPreference[];
  /** True until the choices are there. */
  readonly isLoading: boolean;
  /**
   * Turns one channel of one notification on or off. The choice shows at once and is taken back
   * when the server refuses it; `error` then says why. It never rejects.
   */
  readonly set: (
    notification: string,
    channel: "inbox" | "push",
    enabled: boolean,
  ) => Promise<void>;
  /** Why the last read or change failed, or null. */
  readonly error: NotificationsError<Service, "getPreferences" | "setPreference"> | null;
}
