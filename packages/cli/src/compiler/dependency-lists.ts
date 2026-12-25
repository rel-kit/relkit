/**
 * Resolves the list form of `dependencies` (design D3) against the application's descriptors: each
 * name to the descriptor whose stored ID has that name, and a service's name (D5) to its members.
 */
import { nameOfStoredId } from "relkit/contracts";
import type { NormalizedDescriptor, NormalizationWork } from "./normalize-types.js";
import { serviceEntries } from "./normalize-graph-services.js";
import { isRecord, refId } from "./normalize-utils.js";

/** The descriptor kind each listed kind names; `databases` names database services. */
export const LISTED_KINDS: Readonly<Record<string, string>> = {
  functions: "function",
  tasks: "task",
  jobs: "job",
  events: "event",
  channels: "channel",
  buckets: "bucket",
  cache: "cache",
  agents: "agent",
  emails: "email",
  pdfs: "pdf",
  notifications: "notification",
  constants: "constants",
  prompts: "prompt",
  databases: "service",
};

/** One listed entry and what it resolves to; no targets when nothing has the name. */
export interface ListedEntry {
  readonly kind: string;
  readonly entry: string;
  /** Whether the entry is a service's name, which gives every member it may see. */
  readonly service: boolean;
  readonly targets: readonly NormalizedDescriptor[];
}

const indexes = new WeakMap<
  NormalizationWork,
  Map<string, Map<string, NormalizedDescriptor | null>>
>();

/**
 * Descriptors by listed kind and name; a name two stored IDs share maps to null.
 * @param work - Normalization state.
 * @returns The index, computed once per run.
 */
export function nameIndex(
  work: NormalizationWork,
): ReadonlyMap<string, ReadonlyMap<string, NormalizedDescriptor | null>> {
  const cached = indexes.get(work);
  if (cached !== undefined) return cached;
  const index = new Map<string, Map<string, NormalizedDescriptor | null>>();
  for (const [list, kind] of Object.entries(LISTED_KINDS)) {
    const names = new Map<string, NormalizedDescriptor | null>();
    for (const [id, descriptor] of work.referencesByKind.get(kind) ?? []) {
      if (list === "databases") {
        if (isDatabaseService(descriptor)) names.set(id, descriptor);
        continue;
      }
      if (!id.includes(".")) continue;
      const name = nameOfStoredId(id);
      const existing = names.get(name);
      names.set(name, existing === undefined || existing === descriptor ? descriptor : null);
    }
    index.set(list, names);
  }
  indexes.set(work, index);
  return index;
}

/**
 * The entries of a list-form declaration, resolved.
 * @param dependencies - A descriptor's `dependencies`.
 * @param work - Normalization state.
 * @param ownerId - Stored ID of the declaring descriptor, which its own whole service leaves out.
 * @returns Every listed entry, or undefined for the map form.
 */
export function listedEntries(
  dependencies: unknown,
  work: NormalizationWork,
  ownerId: string,
): readonly ListedEntry[] | undefined {
  if (!isRecord(dependencies) || !Object.values(dependencies).some(Array.isArray)) return undefined;
  const index = nameIndex(work);
  const own = serviceOf(ownerId);
  return Object.entries(dependencies).flatMap(([kind, list]) => {
    const names = index.get(kind);
    if (!Array.isArray(list) || names === undefined) return [];
    return list.flatMap((entry): ListedEntry[] => {
      if (typeof entry !== "string") return [];
      const service = kind !== "databases" && !entry.includes(".");
      const targets = service
        ? [...names].flatMap(([name, target]) =>
            name.startsWith(`${entry}.`) &&
            target !== null &&
            gives({ service: entry, own, kind, target, ownerId, work })
              ? [target]
              : [],
          )
        : [names.get(entry)].flatMap((target) => (target == null ? [] : [target]));
      return [{ kind, entry, service, targets }];
    });
  });
}

/** What decides whether a whole-service entry gives a member. */
interface Giving {
  /** The listed service. */
  readonly service: string;
  /** The declaring descriptor's own service. */
  readonly own: string | undefined;
  /** The dependency kind, such as `functions`. */
  readonly kind: string;
  /** The candidate member. */
  readonly target: NormalizedDescriptor;
  /** Stored ID of the declaring descriptor. */
  readonly ownerId: string;
  /** Normalization state. */
  readonly work: NormalizationWork;
}

/**
 * Whether a whole-service entry gives a member (design D5): every other member of the declaring
 * descriptor's own service, and of another service the members it lists. A kind a service cannot
 * list is not given from outside; the check reports the entry. An event-only function is never
 * given, since it cannot be called.
 */
function gives({ service, own, kind, target, ownerId, work }: Giving): boolean {
  if (kind === "functions" && isEventOnly(target)) return false;
  if (service === own) return target.id !== ownerId;
  return LISTABLE.has(kind) && listedMembers(work).get(service)?.has(target.id) === true;
}

/** The kinds a service lists, so another service may depend on them. */
export const LISTABLE: ReadonlySet<string> = new Set(["functions", "events", "tasks", "jobs"]);
const listed = new WeakMap<NormalizationWork, Map<string, Set<string>>>();

/**
 * The stored IDs each service lists (or maps), by service name.
 * @param work - Normalization state.
 * @returns The members by service, computed once per run.
 */
export function listedMembers(work: NormalizationWork): ReadonlyMap<string, ReadonlySet<string>> {
  const cached = listed.get(work);
  if (cached !== undefined) return cached;
  const members = new Map<string, Set<string>>();
  for (const descriptor of work.descriptors) {
    if (descriptor.kind !== "service" || !isRecord(descriptor.value)) continue;
    const ids = new Set<string>();
    for (const [, target] of serviceEntries(descriptor.value, descriptor, work)) {
      const id = refId(target);
      if (id !== undefined) ids.add(id);
    }
    members.set(nameOfStoredId(descriptor.id), ids);
  }
  listed.set(work, members);
  return members;
}

/**
 * The service a stored ID belongs to, by name: `order-fulfilment.ship` gives `orderFulfilment`,
 * the spelling a list entry uses.
 * @param id - A stored ID.
 * @returns The service's name; undefined for an ID without a service.
 */
export function serviceOf(id: string): string | undefined {
  const dot = id.indexOf(".");
  return dot === -1 ? undefined : nameOfStoredId(id.slice(0, dot));
}

/**
 * Whether a descriptor is outside every service: middleware with a path, raw routes and channels, whose guard
 * gets its clients from the handle (design D9). Its list resolves as from another service, whatever
 * its stored ID begins with.
 * @param descriptor - A normalized descriptor.
 * @returns True for middleware, a raw route and a channel.
 */
export function isOutsideServices(descriptor: NormalizedDescriptor): boolean {
  // Middleware a service owns has no path; its list resolves as from its service (design D16).
  if (descriptor.kind === "middleware")
    return !isRecord(descriptor.value) || descriptor.value.path !== undefined;
  if (descriptor.kind === "channel") return true;
  return descriptor.kind === "route" && isRecord(descriptor.value) && descriptor.value.raw === true;
}

/**
 * The owner ID a descriptor's list resolves against: none for middleware, raw routes and channels.
 * @param descriptor - The declaring descriptor.
 * @returns Its stored ID, or an empty string outside every service.
 */
export function listOwnerId(descriptor: NormalizedDescriptor): string {
  return isOutsideServices(descriptor) ? "" : descriptor.id;
}

/**
 * Whether a function runs only from its event.
 * @param descriptor - A normalized descriptor.
 * @returns True for an event-only function.
 */
export function isEventOnly(descriptor: NormalizedDescriptor): boolean {
  return isRecord(descriptor.value) && descriptor.value.invocationMode === "event-only";
}

/** Whether a service descriptor is a database service. */
function isDatabaseService(descriptor: NormalizedDescriptor): boolean {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  const capability = isRecord(value.capability) ? value.capability : undefined;
  return capability?.kind === "database";
}
