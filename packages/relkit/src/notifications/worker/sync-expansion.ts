/**
 * The calls of one change of a group (Labs, design D23), worked out after it has committed: those for
 * the devices and groups it saw, and for those that came while it ran.
 */
import { Effect } from "effect";
import type { SyncCall } from "../service/group-calls.js";
import {
  memberOfDevice,
  type DeviceTarget,
  type MemberTarget,
  type StoredMember,
  type UserTarget,
} from "../service/sync-target.js";
import { reachesDevice } from "../service/synced-entries.js";
import { DeliveryStore } from "./delivery-store.service.js";
import type { ClaimedDelivery, PreparedDelivery, PushConnection } from "./delivery.types.js";

/**
 * Works out the calls that take the place of a change.
 * @param connection - The entry.
 * @param delivery - The claimed row of the change.
 * @param target - What the row holds.
 * @returns One call for each device and group. Each reads the tables again before it leaves.
 */
export const expandedCalls = Effect.fn("NotificationsWorker.expandedCalls")(function* (
  { entry }: PushConnection,
  { kind, userId, connection, target: stored }: ClaimedDelivery,
  target: UserTarget | DeviceTarget,
) {
  const store = yield* DeliveryStore;
  const erase = (stored as { readonly erase?: true } | null)?.erase;
  const callOf = (group: string, member: StoredMember): SyncCall => {
    const call: MemberTarget = { step: "member", group, member };
    return {
      kind,
      userId,
      connection,
      target: { ...call, ...(erase === undefined ? {} : { erase }) },
    } as SyncCall;
  };

  if (target.step === "device") {
    const groups = new Set([...target.groups, ...(yield* store.groupsOf(userId))]);
    const calls = [...groups].map((group) => callOf(group, target.member));
    return { kind: "expand", calls } satisfies PreparedDelivery as PreparedDelivery;
  }
  const devices = (yield* store.devicesOf(userId)).filter(
    (device) => entry !== undefined && reachesDevice(entry, device),
  );
  const members = new Map(
    [...target.members, ...devices.map(memberOfDevice)].map((member) => [keyOf(member), member]),
  );
  const calls = [...members.values()].map((member) => callOf(target.group, member));
  return { kind: "expand", calls } satisfies PreparedDelivery as PreparedDelivery;
});

function keyOf(member: StoredMember): string {
  return member.kind === "device" ? member.addressHash : member.userId;
}
