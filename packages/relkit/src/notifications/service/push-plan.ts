/**
 * The pushes of one send (design D3 and D6). Planning writes every text and refuses what a provider
 * would refuse, so that a send fails before it has stored a row; storing writes one delivery for
 * each device, or one for a user whose devices the provider holds. Neither calls a provider.
 */
import { uuidv7 } from "../../database/held-sends.js";
import { durationToMillis } from "../../jobs/duration.js";
import { LOCAL_OUTBOX, takesAddress, type ConfiguredPushEntry } from "../configured-push.js";
import type { NotificationDescriptorAny } from "../define-notification.types.js";
import type { SentAudience } from "./accept-input.js";
import type { ServiceTables } from "./context.js";
import { insertDeliveries, startOfSecond } from "./delivery-rows.js";
import { writtenLocale } from "./languages.js";
import type { StoredPushMessage } from "./push-message.js";
import { pushMessagesOf, type MessageSource } from "./push-messages.js";
import type { UserDevice } from "./user-devices.js";

/** One call a provider will get. */
interface PlannedPush {
  /** The device; null for a user whose devices the provider holds, or who has none in development. */
  readonly deviceId: string | null;
  /** The audience of a broadcast; the receiver of every other push is read when it leaves. */
  readonly target?: { readonly kind: "audience"; readonly audience: SentAudience };
  readonly message: StoredPushMessage;
}

/** The pushes of a send: who sends them, and those of each user that has one. */
export interface PushPlan {
  /** The key of the entry that sends them; undefined where nothing does. */
  readonly connection: string | undefined;
  readonly byUser: ReadonlyMap<string, readonly PlannedPush[]>;
  /** The users a provider would reach. The others with a push have it in the local outbox alone. */
  readonly reached: ReadonlySet<string>;
}

/** What a plan is made from. */
export interface PushSource extends MessageSource {
  /** The users whose push is on. */
  readonly users: readonly string[];
  readonly devices: ReadonlyMap<string, readonly UserDevice[]>;
  /** Whether a push for a user without a device is stored for the local outbox. */
  readonly outbox: boolean;
}

/**
 * Plans the pushes of a send. The text in the send's own language is checked even when nobody has
 * a device, so that a notification that is too large fails in development too.
 * @param source - The notification, its receivers and their devices.
 * @returns The pushes, by user.
 * @throws A coded error for a push that no provider would take.
 */
export function planPushes(source: PushSource): PushPlan {
  const { users, devices, entry, outbox, props } = source;
  const { own, inLocale } = pushMessagesOf(source);

  const pushesOf = (userId: string): readonly PlannedPush[] => {
    if (entry?.behavior.targets === "user") return [{ deviceId: null, message: own }];
    return (devices.get(userId) ?? [])
      .filter((device) => entry !== undefined && device.adapter === entry.adapter)
      .filter((device) => entry !== undefined && takesAddress(entry, device.addressKind))
      .map((device) => ({
        deviceId: device.id,
        message: inLocale(source.locale ?? writtenLocale(device.locale, props)),
      }));
  };
  const planned = users.map((userId) => [userId, pushesOf(userId)] as const);
  const reached = planned.filter(([, pushes]) => pushes.length > 0);
  // A developer sees the push before a browser is set up, so a push that reaches nobody is stored too.
  const shown: readonly PlannedPush[] = [{ deviceId: null, message: own }];
  const stored = planned.map(
    ([userId, pushes]) => [userId, pushes.length > 0 ? pushes : shown] as const,
  );
  return {
    connection: connectionOf(entry, outbox),
    byUser: new Map(outbox ? stored : reached),
    reached: new Set(reached.map(([userId]) => userId)),
  };
}

/**
 * The connection a push is stored under.
 * @param entry - The entry that sends it; undefined where the application has none.
 * @param outbox - Whether pushes stay on this machine.
 * @returns Its name; undefined where nothing sends it.
 */
export function connectionOf(
  entry: ConfiguredPushEntry | undefined,
  outbox: boolean,
): string | undefined {
  return entry?.key ?? (outbox ? LOCAL_OUTBOX : undefined);
}

/**
 * Stores the pushes of the rows a send has just stored.
 * @param database - The service's tables, in the transaction of those rows.
 * @param plan - The planned pushes.
 * @param notification - The notification, which says when a push leaves and how long it is worth.
 * @param items - The new rows, without those a repeated key found.
 * @param now - The time of the send.
 * @returns Whether one of them may leave at once.
 */
export async function storePushes(
  database: ServiceTables,
  { connection, byUser }: PushPlan,
  notification: NotificationDescriptorAny,
  items: readonly { readonly id: string; readonly userId: string }[],
  now: Date,
): Promise<boolean> {
  const { push } = notification.channels;
  if (connection === undefined || push === undefined) return false;
  const leaves = now.getTime() + (push.after === undefined ? 0 : durationToMillis(push.after));
  const atOnce = leaves <= now.getTime();
  const rows = items.flatMap(({ id, userId }) =>
    (byUser.get(userId) ?? []).map((planned) => ({
      ...planned,
      id: uuidv7(),
      kind: "push" as const,
      itemId: id,
      userId,
      connection,
      state: "pending" as const,
      nextAt: new Date(atOnce ? startOfSecond(leaves) : leaves),
      // Counted from when it may leave: a wait longer than its worth would drop every push.
      expiresAt: new Date(leaves + durationToMillis(push.ttl)),
      createdAt: now,
    })),
  );
  await insertDeliveries(database, rows);
  return rows.length > 0 && atOnce;
}
