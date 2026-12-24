/**
 * What the row of a call other than a push holds in `target` (design D23 and D26). The rows it is
 * about may be gone when the call is made, so it carries all the call needs.
 */
import type { JsonValue } from "../../contracts/index.js";
import type { DeviceAddress, DevicePlatform, PushMember } from "../provider.types.js";
import type { UserDevice } from "./user-devices.js";

/** A member of a group at the provider. */
export type StoredMember =
  | {
      readonly kind: "device";
      readonly address: DeviceAddress;
      readonly platform: DevicePlatform;
      /** Finds the device that has the address by the time of the call. */
      readonly addressHash: string;
    }
  | { readonly kind: "user"; readonly userId: string };

/** One `join` or `leave` the provider gets. */
export interface MemberTarget {
  readonly step: "member";
  readonly group: string;
  readonly member: StoredMember;
}

/** A user joined or left a group: a call for each device seen then and each one there is by now. */
export interface UserTarget {
  readonly step: "user";
  readonly group: string;
  readonly members: readonly StoredMember[];
}

/** A device came or went: a call for each group its user was in then and each one by now. */
export interface DeviceTarget {
  readonly step: "device";
  readonly member: StoredMember;
  readonly groups: readonly string[];
}

/** A user the provider forgets. */
export interface ForgetTarget {
  readonly step: "forget";
  readonly userId: string;
}

/** A message the provider stops. */
export interface CancelTarget {
  readonly step: "cancel";
  /** The push, whose row has the provider's ID once a call that still runs has ended. */
  readonly deliveryId: string;
  readonly providerId: string | null;
}

/** What a row holds. `erase` removes the row once the provider has made the change, since it names a
 * user who was removed. */
export type SyncTarget = (
  MemberTarget | UserTarget | DeviceTarget | ForgetTarget | CancelTarget
) & { readonly erase?: true };

/**
 * Reads the target of a row.
 * @param target - The column.
 * @returns The target; undefined for a value no version of RelKit wrote.
 */
export function syncTargetOf(target: JsonValue | null): SyncTarget | undefined {
  const stored = target as Partial<SyncTarget> | null;
  return typeof stored?.step === "string" ? (stored as SyncTarget) : undefined;
}

/**
 * A device as a member of a group.
 * @param device - The row of the device.
 * @returns The member, which outlives the row.
 */
export function memberOfDevice(device: UserDevice): StoredMember {
  const { addressHash, platform } = device;
  return { kind: "device", platform, addressHash, address: addressOf(device) };
}

/**
 * The address of a device as an adapter gets it.
 * @param device - The row of the device.
 * @returns The address with its kind.
 */
export function addressOf({
  address,
  addressKind,
}: Pick<UserDevice, "address" | "addressKind">): DeviceAddress {
  return addressKind === "token"
    ? { kind: addressKind, token: address }
    : { kind: addressKind, fid: address };
}

/**
 * The member as an adapter gets it.
 * @param member - The stored member.
 * @returns It without what only RelKit reads.
 */
export function pushMemberOf(member: StoredMember): PushMember {
  if (member.kind === "user") return member;
  const { kind, address, platform } = member;
  return { kind, address, platform };
}
