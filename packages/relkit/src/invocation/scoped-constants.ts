/**
 * The constants of each descriptor, kept beside the flat constants object a handler reads. Two
 * descriptors may have the same key, which the flat object cannot hold, so the engine reads the
 * values of a listed constants descriptor here.
 */
import { sharedAcrossCopies } from "./package-identity.js";

/** Resolved constants by the stored ID of their descriptor, then by key. */
export type ScopedConstants = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

// Shared so the engine of one package copy finds what the resolver of another recorded. The flat
// object is the key: a field on the resolved context would reach handlers, which get all of it.
const scopes = sharedAcrossCopies(
  "scoped-constants@1",
  () => new WeakMap<object, ScopedConstants>(),
);

/**
 * Records the values of each descriptor for one resolved constants object.
 * @param constants - The flat constants object a handler context carries.
 * @param scoped - The same constants by stored ID, then key.
 */
export function recordScopedConstants(constants: object, scoped: ScopedConstants): void {
  scopes.set(constants, scoped);
}

/**
 * The values of one constants descriptor.
 * @param constants - The flat constants object a handler context carries.
 * @param id - Stored ID of the descriptor.
 * @returns Its values by key; undefined when no resolver recorded them, as in a test's own object.
 */
export function scopedConstantsOf(
  constants: object,
  id: string,
): Readonly<Record<string, unknown>> | undefined {
  const scoped = scopes.get(constants);
  return scoped !== undefined && Object.hasOwn(scoped, id) ? scoped[id] : undefined;
}
