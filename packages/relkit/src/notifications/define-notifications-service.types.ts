/** The options and the result of `defineNotificationsService`. */
import type { AccessSession } from "../contracts/access.types.js";
import type { ConnectionName } from "../contracts/profile.types.js";
import type { DurationInput } from "../jobs/duration.types.js";
import type { ImportedService } from "../services/import-service.js";
import type { NotificationsExport } from "./service/export.js";

/**
 * What the inbox keeps, and whether it is live.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationsInboxOptions {
  /** Whether an open page hears of a new notification at once, over a channel that needs a `cache`
   * entry. On by default; with `false`, a page asks again from time to time. */
  readonly live?: boolean;
  /** How long a notification stays in the inbox. `"90 days"` by default. */
  readonly retention?: DurationInput;
}

/**
 * How devices are kept.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface NotificationsDeviceOptions {
  /** How long a device that is not seen is kept. `"270 days"` by default. */
  readonly staleAfter?: DurationInput;
}

/**
 * The options of `defineNotificationsService`. None is required.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface DefineNotificationsServiceOptions {
  /** What the inbox keeps, and whether it is live. */
  readonly inbox?: NotificationsInboxOptions;
  /** How devices are kept. */
  readonly devices?: NotificationsDeviceOptions;
  /** The language of a notification sent without one. `"en"` by default. */
  readonly defaultLocale?: string;
  /** The languages the application writes, `defaultLocale` among them; that one alone by default.
   * A device that asks for another language gets `defaultLocale`. */
  readonly locales?: readonly string[];
  /** Reads the user's ID from the session. `session.user.id` by default. */
  readonly userId?: (session: AccessSession) => string;
  /** The `database` entry that holds the tables, for an application with several. */
  readonly database?: ConnectionName<"database">;
}

/**
 * The notifications service of an application, named by its folder.
 * @experimental Notifications are Labs and can change in any release.
 */
export type NotificationsService = ImportedService<NotificationsExport>;

export type { NotificationsExport } from "./service/export.js";
