/**
 * The proof a browser shows a provider that holds the devices (Labs, design D25). The adapter signs
 * it with a key of its entry's connection, which the service never sees: startup gives it a function
 * for each entry, and an entry without one has its identity turned off or is not started.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { PushIdentity } from "./provider.types.js";

/** Signs the proof of a user with the key of one entry. */
export type SignIdentity = (userId: string) => Promise<PushIdentity>;

// Shared so the function startup binds is found by the service of another package copy. The key is
// what the mounting call keeps, as for the push entries.
const signers = sharedAcrossCopies(
  "push-identity@1",
  () => new WeakMap<object, ReadonlyMap<string, SignIdentity>>(),
);

/**
 * Sets how the entries of an application sign.
 * @param settings - What the mounting call keeps for the service.
 * @param byEntry - The function of each entry that signs, by its key.
 */
export function bindIdentitySigners(
  settings: object | undefined,
  byEntry: ReadonlyMap<string, SignIdentity>,
): void {
  if (settings !== undefined) signers.set(settings, byEntry);
}

/**
 * How an entry signs.
 * @param settings - What the mounting call keeps for the service.
 * @param entry - The entry's key.
 * @returns The function; undefined for an entry that signs nothing.
 */
export function identitySignerOf(
  settings: object | undefined,
  entry: string,
): SignIdentity | undefined {
  return settings === undefined ? undefined : signers.get(settings)?.get(entry);
}
