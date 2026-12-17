/**
 * Resolves a list service's names (design D7) into the member entries a map gives, keyed by the
 * word: `functions: ["orders.createOrder"]` gives the entry `createOrder`. Public marking, graph
 * nodes and edges then read list and map services the same way.
 */
import { nameOfStoredId } from "relkit/contracts";
import type { NormalizationWork, NormalizedDescriptor } from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/** Each list key and the kind it names. */
const LISTS = [
  ["functions", "function"],
  ["events", "event"],
  ["tasks", "task"],
  ["jobs", "job"],
  ["middleware", "middleware"],
] as const;

/** One listed name and what it resolves to. */
export interface ServiceListEntry {
  readonly kind: string;
  readonly name: string;
  readonly word: string;
  readonly target?: NormalizedDescriptor;
}

const indexes = new WeakMap<readonly NormalizedDescriptor[], Map<string, NormalizedDescriptor>>();

/**
 * Indexes descriptors by kind and name, once per descriptor list.
 * @param descriptors - Normalized descriptors with resolved IDs.
 * @returns `<kind>:<name>` to descriptor.
 */
function byName(descriptors: readonly NormalizedDescriptor[]) {
  const cached = indexes.get(descriptors);
  if (cached !== undefined) return cached;
  const index = new Map<string, NormalizedDescriptor>();
  for (const descriptor of descriptors)
    if (!descriptor.id.startsWith("unbound."))
      index.set(`${descriptor.kind}:${nameOfStoredId(descriptor.id)}`, descriptor);
  indexes.set(descriptors, index);
  return index;
}

/**
 * The listed names of a service, in list order, each with the descriptor it names.
 * @param value - The service's evaluated value.
 * @param work - Normalization state holding the resolved descriptors.
 * @returns One entry per listed name; a name that resolves to nothing has no target.
 */
export function serviceListEntries(
  value: Readonly<Record<string, unknown>>,
  work: Pick<NormalizationWork, "descriptors">,
): readonly ServiceListEntry[] {
  const index = byName(work.descriptors);
  return LISTS.flatMap(([key, kind]) => {
    const list = value[key];
    if (!Array.isArray(list)) return [];
    return list.flatMap((name) => {
      if (typeof name !== "string") return [];
      const target = index.get(`${kind}:${name}`);
      const word = name.slice(name.lastIndexOf(".") + 1);
      return [{ kind, name, word, ...(target === undefined ? {} : { target }) }];
    });
  });
}

/**
 * The member entries a list gives, in the shape of a map's entries: the word, and a reference.
 * @param value - The service's evaluated value.
 * @param work - Normalization state holding the resolved descriptors.
 * @returns `[word, reference]` for each listed name that resolves.
 */
export function serviceListMembers(
  value: Readonly<Record<string, unknown>>,
  work: Pick<NormalizationWork, "descriptors">,
): readonly [string, unknown][] {
  // Owned middleware is not a member of the service's handle; it runs only where a file mounts it.
  return serviceListEntries(value, work).flatMap(({ kind, word, target }) =>
    target === undefined || kind === "middleware"
      ? []
      : [[word, { kind, id: target.id, ref: { kind, id: target.id } }] as [string, unknown]],
  );
}

/**
 * The events list services name, for the runtime manifest.
 * @param services - Normalized service descriptors.
 * @param events - Normalized event descriptors.
 * @returns The events whose name some service lists.
 */
export function listedEvents(
  services: readonly NormalizedDescriptor[],
  events: readonly NormalizedDescriptor[],
): readonly NormalizedDescriptor[] {
  const names = new Set(
    services.flatMap(({ value }) => {
      const list = isRecord(value) ? value.events : undefined;
      return Array.isArray(list) ? list.filter((name) => typeof name === "string") : [];
    }),
  );
  return names.size === 0 ? [] : events.filter(({ id }) => names.has(nameOfStoredId(id)));
}
