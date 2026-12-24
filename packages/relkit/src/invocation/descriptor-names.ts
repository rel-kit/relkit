/**
 * Descriptors by kind and name (design D3), recorded as the generated manifest binds each stored
 * ID, so the engine resolves a list of names without a second table in the manifest.
 */
import { nameOfStoredId } from "../contracts/names.js";
import { sharedAcrossCopies } from "./package-identity.js";

/** A name two stored IDs of one kind share resolves to neither; `relkit check` reports it. */
const AMBIGUOUS = Symbol("ambiguous");
type Entry = object | typeof AMBIGUOUS;

/** The kinds a service lists, by descriptor kind, and the service field that lists them. */
const SERVICE_FIELDS: Readonly<Record<string, string>> = {
  function: "functions",
  event: "events",
  task: "tasks",
  job: "jobs",
};

// Shared so a descriptor bound by one package copy is found by the engine of another.
const index = sharedAcrossCopies("descriptor-names@1", () => new Map<string, Map<string, Entry>>());
const ids = sharedAcrossCopies("descriptor-name-ids@1", () => new WeakMap<object, string>());

/**
 * Records a descriptor under its name once its stored ID is bound. A later descriptor bound to the
 * same stored ID replaces the earlier one, as when one test process loads an application twice.
 * @param descriptor - The bound descriptor.
 * @param id - Its stored ID.
 */
export function recordDescriptorName(descriptor: object, id: string): void {
  const kind = kindOf(descriptor);
  if (kind === undefined || (!id.includes(".") && kind !== "service")) return;
  const name = nameOfStoredId(id);
  const names = index.get(kind) ?? new Map<string, Entry>();
  index.set(kind, names);
  const existing = names.get(name);
  if (existing === undefined || existing === descriptor || ids.get(existing as object) === id)
    names.set(name, descriptor);
  else names.set(name, AMBIGUOUS);
  ids.set(descriptor, id);
}

/**
 * The descriptors a list entry names: one for `<service>.<word>`; for a whole service (design D5),
 * the members that service lists, or every other member when the entry is the owner's own service.
 * A whole service never gives an event-only function, which cannot be called.
 * @param kind - Descriptor kind, such as `cache`.
 * @param entry - The listed name.
 * @param ownerId - Stored ID of the descriptor that lists it.
 * @returns The names and descriptors; empty when nothing of that kind has the name.
 */
export function descriptorsNamed(
  kind: string,
  entry: string,
  ownerId?: string,
): readonly (readonly [name: string, descriptor: object])[] {
  const names = index.get(kind);
  if (names === undefined) return [];
  if (entry.includes(".")) {
    const descriptor = names.get(entry);
    return descriptor === undefined || descriptor === AMBIGUOUS ? [] : [[entry, descriptor]];
  }
  const own = ownerId !== undefined && nameOfStoredId(ownerId).split(".")[0] === entry;
  const listed = own ? undefined : listedBy(entry, kind);
  return [...names].flatMap(([name, descriptor]) => {
    if (descriptor === AMBIGUOUS || !name.startsWith(`${entry}.`)) return [];
    if (own ? ids.get(descriptor) === ownerId : listed?.has(name) !== true) return [];
    return isEventOnly(descriptor) ? [] : [[name, descriptor] as const];
  });
}

/**
 * Every descriptor of a kind the application bound, such as its notifications.
 * @param kind - Descriptor kind.
 * @returns The names and descriptors, by name; a name two of them share is left out.
 */
export function descriptorsOfKind(
  kind: string,
): readonly (readonly [name: string, descriptor: object])[] {
  return [...(index.get(kind) ?? [])]
    .flatMap(([name, descriptor]) =>
      descriptor === AMBIGUOUS ? [] : [[name, descriptor] as const],
    )
    .sort(([left], [right]) => (left < right ? -1 : 1));
}

/**
 * Whether a function can only run from its event.
 * @param descriptor - A bound descriptor.
 * @returns True for an event-only function.
 */
export function isEventOnly(descriptor: object): boolean {
  return (descriptor as { readonly invocationMode?: string }).invocationMode === "event-only";
}

/** The names a service lists for a kind, from its lists or its member maps. */
function listedBy(service: string, kind: string): ReadonlySet<string> {
  const field = SERVICE_FIELDS[kind];
  const descriptor = index.get("service")?.get(service);
  if (field === undefined || descriptor === undefined || descriptor === AMBIGUOUS) return new Set();
  const members = (descriptor as Readonly<Record<string, object | undefined>>)[field];
  if (Array.isArray(members))
    return new Set(members.filter((name): name is string => typeof name === "string"));
  return new Set(
    Object.values(members ?? {}).flatMap((member: object) => {
      const id = ids.get(member);
      return id === undefined ? [] : [nameOfStoredId(id)];
    }),
  );
}

function kindOf(descriptor: object): string | undefined {
  const value = descriptor as {
    readonly kind?: string;
    readonly ref?: { readonly kind?: string };
  };
  const kind = value.ref?.kind ?? value.kind;
  return typeof kind === "string" ? kind : undefined;
}

/** A name: a service, a dot, then one or more words (`orders.exportOrders`). */
const NAME = /^[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z][A-Za-z0-9-]*)+$/;

/**
 * Whether a value has the shape of a name. That a descriptor of the right kind has it is the
 * compiler's check, and the bind's.
 * @param value - An option value.
 * @returns True for a string such as `orders.exportOrders`.
 */
export function isDescriptorName(value: unknown): value is string {
  return typeof value === "string" && NAME.test(value);
}

/**
 * A lookup of one named descriptor (design D10). It asks the registry on every call, so a second
 * load of the application in one process finds the new descriptor. Before the bind, or for a name
 * nothing has, it gives undefined.
 * @param kind - Descriptor kind, such as `task`.
 * @param name - The name the option holds.
 * @returns The lookup.
 */
export function namedDescriptorLookup(kind: string, name: string): () => object | undefined {
  return () => descriptorsNamed(kind, name)[0]?.[1];
}
