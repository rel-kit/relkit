/**
 * The calls that keep the groups of a provider in step (design D23). A change stores one row for each
 * entry in its own transaction, and the worker makes the calls of it once that has committed: it adds
 * the devices and the groups there are by then, so that a device that registers while its user
 * joins a group is not missed by both.
 */
import { uuidv7 } from "../../database/held-sends.js";
import type { ConfiguredPushEntry } from "../configured-push.js";
import type { ServiceTables } from "./context.js";
import { insertDeliveries, startOfSecond } from "./delivery-rows.js";
import { memberOfDevice, type SyncTarget } from "./sync-target.js";
import { reachesDevice } from "./synced-entries.js";
import type { UserDevice } from "./user-devices.js";

/** The kinds of call that are no push. */
export type SyncKind = "join" | "leave" | "forget" | "cancel";

/** A call to store. */
export interface SyncCall {
  readonly kind: SyncKind;
  readonly userId: string;
  readonly connection: string;
  readonly target: SyncTarget;
}

/** A change of the groups of users. */
export interface GroupChange {
  readonly kind: "join" | "leave";
  readonly group: string;
  readonly users: readonly string[];
  /** The devices of the users now, by user. */
  readonly devices: ReadonlyMap<string, readonly UserDevice[]>;
}

/**
 * The calls for users who joined or left a group.
 * @param entries - The entries whose adapter keeps groups.
 * @param change - The group, the users and their devices.
 * @returns One call per entry and user.
 */
export function callsOfUsers(
  entries: readonly ConfiguredPushEntry[],
  { kind, group, users, devices }: GroupChange,
): readonly SyncCall[] {
  const targetOf = (entry: ConfiguredPushEntry, userId: string): SyncTarget => {
    if (entry.behavior.targets === "user")
      return { step: "member", group, member: { kind: "user", userId } };
    const own = (devices.get(userId) ?? []).filter((device) => reachesDevice(entry, device));
    return { step: "user", group, members: own.map(memberOfDevice) };
  };
  return entries.flatMap((entry) =>
    users.map((userId) => ({
      kind,
      userId,
      connection: entry.key,
      target: targetOf(entry, userId),
    })),
  );
}

/**
 * The calls for devices that came or went. A provider that holds the devices has nothing to do.
 * @param entries - The entries whose adapter keeps groups.
 * @param kind - Whether the devices join or leave the groups of their users.
 * @param devices - Each device, with the groups of its user now.
 * @returns One call per entry that sends to the device.
 */
export function callsOfDevices(
  entries: readonly ConfiguredPushEntry[],
  kind: "join" | "leave",
  devices: readonly { readonly device: UserDevice; readonly groups: readonly string[] }[],
): readonly SyncCall[] {
  return devices.flatMap(({ device, groups }) =>
    entries
      .filter((entry) => reachesDevice(entry, device))
      .map((entry) => ({
        kind,
        userId: device.userId,
        connection: entry.key,
        target: { step: "device" as const, member: memberOfDevice(device), groups },
      })),
  );
}

/**
 * Stores calls that are due now.
 * @param database - The service's tables, in the transaction of the change.
 * @param calls - The calls.
 * @param now - The time of the change.
 */
export async function storeCalls(
  database: Pick<ServiceTables, "deliveries">,
  calls: readonly SyncCall[],
  now: Date,
): Promise<void> {
  await insertDeliveries(
    database,
    calls.map(({ target, ...call }) => ({
      ...call,
      target: { ...target },
      id: uuidv7(),
      state: "pending" as const,
      nextAt: new Date(startOfSecond(now.getTime())),
      createdAt: now,
    })),
  );
}
