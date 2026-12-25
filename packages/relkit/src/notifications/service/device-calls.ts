/** The groups of devices that come and go (design D10): a device joins and leaves with its user. */
import type { ConfiguredPushEntry } from "../configured-push.js";
import type { ServiceTables } from "./context.js";
import { callsOfDevices, storeCalls } from "./group-calls.js";
import { groupsToLeave } from "./memberships.js";
import type { UserDevice } from "./user-devices.js";

/** Devices that came and went in one transaction. */
export interface DeviceChange {
  readonly joined?: UserDevice | undefined;
  readonly left: readonly UserDevice[];
}

/**
 * Stores the calls that take devices out of the groups of their users and put a new one in.
 * @param database - The service's tables, in the transaction of the change.
 * @param entries - The entries whose adapter keeps groups.
 * @param change - The devices.
 * @param now - The time of the change.
 */
export async function storeDeviceCalls(
  database: Pick<ServiceTables, "deliveries" | "memberships">,
  entries: readonly ConfiguredPushEntry[],
  { joined, left }: DeviceChange,
  now: Date,
): Promise<void> {
  if (!entries.some(({ behavior }) => behavior.targets === "device")) return;
  const leaving = [];
  for (const device of left)
    leaving.push({ device, groups: await groupsToLeave(database, device.userId) });
  // The worker reads the groups a new device joins, for its user may be joining one right now.
  const joining = joined === undefined ? [] : [{ device: joined, groups: [] }];
  await storeCalls(
    database,
    [...callsOfDevices(entries, "leave", leaving), ...callsOfDevices(entries, "join", joining)],
    now,
  );
}
