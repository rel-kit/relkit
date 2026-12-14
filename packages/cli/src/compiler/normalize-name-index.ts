/**
 * The compiler's index of descriptors by kind and name (design D10), built from normalized stored
 * IDs. The named-reference passes read it to give a reference written as a name the descriptor an
 * import gives. A name two stored IDs of one kind share stands for neither; `relkit check` reports it.
 */
import { nameOfStoredId } from "relkit/contracts";
import type { NormalizedDescriptor } from "./normalize-types.js";

/** Descriptors by kind and name; a name two stored IDs of one kind share maps to null. */
export type NameIndex = ReadonlyMap<string, ReadonlyMap<string, NormalizedDescriptor | null>>;

/**
 * The descriptor of a kind a name has, unless two stored IDs share the name.
 * @param index - Descriptors by kind and name.
 * @param kind - Descriptor kind, such as `function`.
 * @param name - The name, such as `orders.getOrder`.
 * @returns The descriptor, or undefined.
 */
export function named(
  index: NameIndex,
  kind: string,
  name: string,
): NormalizedDescriptor | undefined {
  return index.get(kind)?.get(name) ?? undefined;
}

/**
 * Indexes descriptors by kind and name, and transforms by stored ID.
 * @param descriptors - The workspace's descriptors.
 * @returns The index.
 */
export function indexByName(descriptors: readonly NormalizedDescriptor[]): NameIndex {
  const index = new Map<string, Map<string, NormalizedDescriptor | null>>();
  const put = (kind: string, key: string, descriptor: NormalizedDescriptor) => {
    const names = index.get(kind) ?? new Map<string, NormalizedDescriptor | null>();
    index.set(kind, names);
    const existing = names.get(key);
    names.set(key, existing === undefined || existing === descriptor ? descriptor : null);
  };
  for (const descriptor of descriptors) {
    if (descriptor.kind === "transform") put("transform-id", descriptor.id, descriptor);
    if (descriptor.id.includes("."))
      put(descriptor.kind, nameOfStoredId(descriptor.id), descriptor);
  }
  return index;
}

/**
 * The errors a declared-error list gives: an imported error as it is, a name as the error it has.
 * @param index - Descriptors by kind and name.
 * @param declared - The list as written.
 * @param missing - Called with a name no error has, which is left out.
 * @returns The error values.
 */
export function declaredErrorValues(
  index: NameIndex,
  declared: readonly unknown[],
  missing: (name: string) => void = () => undefined,
): unknown[] {
  return declared.flatMap((entry) => {
    if (typeof entry !== "string") return [entry];
    const error = named(index, "error", entry);
    if (error !== undefined) return [error.value];
    missing(entry);
    return [];
  });
}
