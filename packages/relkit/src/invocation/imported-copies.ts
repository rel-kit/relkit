/**
 * The member copies `importService` makes (design D8, Labs), so the engine can tell an import's
 * member from the application's own without reading the services module. The set is shared by every
 * copy of relkit in a process, like the rest of an import's identity.
 */
import { sharedAcrossCopies } from "./package-identity.js";

const copies = sharedAcrossCopies("imported-member-copies@1", () => new WeakSet<object>());

/**
 * Records a descriptor as a member copy of an import.
 * @param descriptor - The copy `importService` defined.
 * @returns The same descriptor.
 * @experimental
 */
export function markImportedCopy<T extends object>(descriptor: T): T {
  copies.add(descriptor);
  return descriptor;
}

/**
 * Whether a value is a member copy of an import.
 * @param value - A declared dependency.
 * @returns True for a descriptor `importService` made.
 * @experimental
 */
export function isImportedCopy(value: unknown): boolean {
  return typeof value === "object" && value !== null && copies.has(value);
}
