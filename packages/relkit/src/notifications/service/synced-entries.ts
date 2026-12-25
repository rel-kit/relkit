/** The push entries that a change of a group or of a user is carried to. */
import { descriptorsOfKind } from "../../invocation/descriptor-names.js";
import {
  pushEntriesOf,
  pushEntryFor,
  pushesStayLocal,
  takesAddress,
  type ConfiguredPushEntry,
} from "../configured-push.js";
import type { NotificationDescriptorAny } from "../define-notification.types.js";
import type { PushAbilities } from "../provider.types.js";
import type { UserDevice } from "./user-devices.js";

/**
 * The entries a notification uses. The server starts no other one, so nothing would make its calls.
 * @param settings - What the mounting call keeps for the service.
 * @returns The entries, by key.
 */
export function usedEntries(settings: object | undefined): readonly ConfiguredPushEntry[] {
  const used = new Set(
    descriptorsOfKind("notification").map(([, descriptor]) => {
      const { push } = (descriptor as NotificationDescriptorAny).channels;
      return push === undefined ? undefined : pushEntryFor(settings, push)?.key;
    }),
  );
  return pushEntriesOf(settings).filter(({ key }) => used.has(key));
}

/**
 * The used entries whose adapter declares an ability; none under `relkit dev`, which asks no
 * provider for anything.
 * @param settings - What the mounting call keeps for the service.
 * @param ability - What the adapter declares.
 * @returns The entries, by key.
 */
export function entriesWith(
  settings: object | undefined,
  ability: keyof PushAbilities,
): readonly ConfiguredPushEntry[] {
  if (pushesStayLocal(settings)) return [];
  return usedEntries(settings).filter(({ behavior }) => behavior[ability] !== undefined);
}

/**
 * Whether an entry sends to a device.
 * @param entry - The entry.
 * @param device - The device.
 * @returns True when the device registered with its adapter and an address it takes.
 */
export function reachesDevice(
  entry: ConfiguredPushEntry,
  { adapter, addressKind }: Pick<UserDevice, "adapter" | "addressKind">,
): boolean {
  return entry.adapter === adapter && takesAddress(entry, addressKind);
}
