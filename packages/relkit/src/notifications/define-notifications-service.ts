/**
 * `defineNotificationsService` (design D2): mounts the notifications service RelKit ships, as
 * `importService` mounts a package's. The application's folder names it.
 */
import { validateSync } from "../schema/index.js";
import { mountExport } from "../services/mount-export.js";
import type {
  DefineNotificationsServiceOptions,
  NotificationsService,
} from "./define-notifications-service.types.js";
import { liveExport, quietExport } from "./service/export.js";
import { notificationsProps, type NotificationsSettings } from "./service/options.js";

const DEFINER = "defineNotificationsService";

/** Every option, and the options inside those that are a group. */
const OPTIONS: Readonly<Record<string, ReadonlySet<string> | undefined>> = {
  inbox: new Set(["live", "retention"]),
  devices: new Set(["staleAfter"]),
  defaultLocale: undefined,
  locales: undefined,
  userId: undefined,
  database: undefined,
};

/**
 * Adds the notifications service to an application: the inbox, the preferences and their tables. Put
 * it in `src/services/<name>/service.ts`; the folder names its functions and tables. It finds the
 * application's notifications itself.
 * @param options - Retention, languages, the user's ID and the database entry. None is required.
 * @returns The service, to export under the folder's name.
 * @throws TypeError for an unknown option or a malformed one.
 * @example
 * export const notifications = defineNotificationsService({
 *   inbox: { retention: "30 days" },
 *   locales: ["en", "ar"],
 * });
 * @experimental Notifications are Labs and can change in any release.
 */
export function defineNotificationsService(
  options: DefineNotificationsServiceOptions = {},
): NotificationsService {
  assertKnownOptions(options);
  const { userId, database, ...props } = options;
  if (userId !== undefined && typeof userId !== "function")
    throw new TypeError(`${DEFINER} userId must be a function of the session.`);
  assertProps(props);
  const settings: NotificationsSettings = { userId };
  return mountExport(
    options.inbox?.live === false ? quietExport : liveExport,
    { props, ...(database === undefined ? {} : { database }) },
    settings,
  ) as NotificationsService;
}

function assertKnownOptions(options: unknown): void {
  for (const key of Object.keys(recordOf("options", options)))
    if (!Object.hasOwn(OPTIONS, key)) throw new TypeError(`"${key}" is not a ${DEFINER} option.`);
  for (const [group, accepted] of Object.entries(OPTIONS)) {
    const value: unknown = Reflect.get(options as object, group);
    if (accepted === undefined || value === undefined) continue;
    for (const key of Object.keys(recordOf(group, value)))
      if (!accepted.has(key)) throw new TypeError(`"${group}.${key}" is not a ${DEFINER} option.`);
  }
}

function recordOf(name: string, value: unknown): object {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError(`${DEFINER} ${name} must be an object.`);
  return value;
}

/** Checks the props here, where the message can name this call rather than an import. */
function assertProps(props: object): void {
  const result = validateSync(notificationsProps, props);
  if ("value" in result) return;
  const { message = "malformed", path = [] } = result.issues[0] ?? {};
  const option = path.map((part) => String(typeof part === "object" ? part.key : part)).join(".");
  throw new TypeError(`${DEFINER} ${option === "" ? "options" : option}: ${message}.`);
}
