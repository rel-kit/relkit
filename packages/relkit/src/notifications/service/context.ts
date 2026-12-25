/**
 * What the functions of the service read from their context. RelKit's own source has no generated
 * registry, so the service types its database, its props and its settings here, once.
 */
import type { PublicClock } from "../../runtime-effect/clock.types.js";
import { defineDatabase } from "../../database/define-database.js";
import type { Database } from "../../database/define-database.types.js";
import { accessFailure } from "../../invocation/access-failure.js";
import { durationToMillis } from "../../jobs/duration.js";
import { mountedServiceOf, mountSettingsOf } from "../../services/import-context.js";
import { isTooLong } from "../runtime-errors.js";
import type { notificationEntities } from "./entities.js";
import type { NotificationsProps, NotificationsSettings } from "./options.js";

/** The `dependencies` of a function that uses the service's database. */
export const usesDatabase = { databases: ["database"] } as {};

/** The `dependencies` of a function that also changes what an inbox shows. */
export const changesInbox = { databases: ["database"], channels: ["notifications.inbox"] } as {};

type Declared = ReturnType<typeof defineDatabase<typeof notificationEntities>>;

/** The repositories of the service's tables, and `transaction`. */
export type ServiceTables = Database<Declared>;

/** What the engine gives every function, and the mount adds. */
interface HandlerContext {
  readonly time: PublicClock;
  readonly auth: { readonly getSession: () => Promise<unknown> };
}

interface MountedContext {
  readonly database: ServiceTables;
  readonly props: NotificationsProps;
}

/**
 * The service's tables, under the keys of its own entities.
 * @param context - The context of one of the service's functions.
 * @returns The repositories and `transaction`.
 */
export function databaseOf(context: object): ServiceTables {
  return (context as MountedContext).database;
}

/**
 * The options of the mount, with their defaults.
 * @param context - The context of one of the service's functions.
 * @returns The options.
 */
export function propsOf(context: object): NotificationsProps {
  return (context as MountedContext).props;
}

/**
 * The signed-in user.
 * @param context - The context of one of the service's functions.
 * @returns The user's ID.
 * @throws The `unauthenticated` failure without a session; TypeError when `userId` gives no ID,
 *   since a broadcast is stored under the empty one, or one no notification can be sent to.
 */
export async function currentUserOf(context: Pick<HandlerContext, "auth">): Promise<string> {
  const session = await context.auth.getSession();
  if (session === null || session === undefined) throw accessFailure(false);
  const { userId = defaultUserId } = (mountSettingsOf(context) ?? {}) as NotificationsSettings;
  const user: unknown = userId(session as never);
  if (typeof user !== "string" || user === "" || isTooLong(user))
    throw new TypeError(
      "defineNotificationsService userId must return the ID of the user, of at most 255 characters.",
    );
  return user;
}

/**
 * The filter every read and write of an inbox starts from: the user's own rows that are listed in
 * the inbox and are not older than its retention.
 * @param context - The context of one of the service's functions.
 * @returns A `where` of `items`.
 * @throws As `currentUserOf` does.
 */
export async function ownInboxOf(context: HandlerContext) {
  const userId = await currentUserOf(context);
  const oldest = context.time.now().getTime() - durationToMillis(propsOf(context).inbox.retention);
  return { userId, inbox: true, createdAt: { $gte: new Date(oldest) } };
}

/**
 * The live channel by its name in the application, which a client subscribes to.
 * @param context - The context of one of the service's functions.
 * @returns The name; null when the application turned the channel off.
 */
export function channelOf(context: object): string | null {
  return propsOf(context).inbox.live ? `${mountedServiceOf(context)}.inbox` : null;
}

/**
 * `context.fail` of the service's own errors, whose names no registry types here.
 * @param context - The context of a function that lists the error.
 * @returns A function that throws the named error with its data.
 */
export function failOf(context: object): (name: string, data: object) => never {
  return (context as { readonly fail: (name: string, data: object) => never }).fail;
}

function defaultUserId(session: unknown): string {
  return (session as { readonly user: { readonly id: string } }).user.id;
}
