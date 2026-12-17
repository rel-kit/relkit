/**
 * What `importService` keeps for each import (design D8, Labs), held apart from the import itself so
 * that the binding of siblings and the making of members read the same state. The map is shared by
 * every copy of relkit in a process, like the rest of an import's identity, and so are the siblings
 * an application binds, kept beside the state so that only `bindImportSiblings` sets them.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { ImportState } from "./import-state.types.js";

const states = sharedAcrossCopies(
  "imported-service-states@2",
  () => new WeakMap<object, ImportState>(),
);
const bound = sharedAcrossCopies(
  "imported-service-siblings@1",
  () => new WeakMap<object, ReadonlyMap<string, string>>(),
);

/**
 * Keeps the state of a new import.
 * @param descriptor - What `importService` returns.
 * @param state - What it was given and resolved.
 * @experimental
 */
export function keepImportState(descriptor: object, state: ImportState): void {
  states.set(descriptor, state);
}

/**
 * Whether a value was made by `importService`.
 * @param value - A candidate export of `service.ts`.
 * @returns True for an import.
 * @experimental
 */
export function isImportedService(value: unknown): value is object {
  return value !== null && typeof value === "object" && states.has(value);
}

/**
 * What an import was given and resolved when its `service.ts` loaded.
 * @param descriptor - What `importService` returned.
 * @returns The import; undefined for any other value.
 * @experimental
 */
export function importStateOf(descriptor: object): Readonly<ImportState> | undefined {
  return states.get(descriptor);
}

/**
 * The state of an import that `importService` itself updates, as when it makes the members.
 * @param descriptor - What `importService` returned.
 * @returns The import; undefined for any other value.
 * @experimental
 */
export function ownImportStateOf(descriptor: object): ImportState | undefined {
  return states.get(descriptor);
}

/**
 * Keeps the siblings `bindImportSiblings` resolved for an import.
 * @param state - The import.
 * @param siblings - Each sibling's service name, by its name in the package.
 * @experimental
 */
export function keepImportSiblings(
  state: Readonly<ImportState>,
  siblings: ReadonlyMap<string, string>,
): void {
  bound.set(state, siblings);
}

/**
 * The siblings bound for an import.
 * @param state - The import.
 * @returns Each sibling's service name; undefined until the application binds them.
 * @experimental
 */
export function boundSiblingsOf(
  state: Readonly<ImportState>,
): ReadonlyMap<string, string> | undefined {
  return bound.get(state);
}
