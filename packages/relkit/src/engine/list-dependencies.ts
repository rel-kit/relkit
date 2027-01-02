/**
 * The list form of `dependencies` in a handler's context (design D3): each listed name is resolved
 * to its descriptor, the clients are built as for the earlier form under the full name, then nested
 * by service; nothing is ambient but what the list declares.
 */
import { descriptorsNamed, isEventOnly } from "../invocation/descriptor-names.js";
import { DependencyNotConfiguredError } from "./dependency-errors.js";
import type {
  DependencyCategory,
  DependencyClientMaps,
  DependencyDeclarations,
  DependencyRefLike,
} from "./dependencies.types.js";
import { nestByService } from "./list-values.js";

/** The descriptor kind each listed kind names. */
const LISTED_KINDS: Readonly<Record<string, string>> = {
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
};

/** A list form resolved: declarations keyed by full name, and the named constants and prompts. */
export interface ResolvedLists {
  readonly declarations: DependencyDeclarations;
  readonly values: Readonly<Record<"constants" | "prompts", Readonly<Record<string, object>>>>;
  /** Whether `databases` lists `"database"`, the default database. */
  readonly database: boolean;
  /** The hooks listed, by full name (Labs). */
  readonly hooks: readonly string[];
}

/**
 * Whether `dependencies` is the list form: some kind is given as an array.
 * @param dependencies - Declared dependencies.
 * @returns True for the list form.
 */
export function isListForm(dependencies: unknown): boolean {
  return (
    dependencies !== null &&
    typeof dependencies === "object" &&
    Object.values(dependencies).some(Array.isArray)
  );
}

/**
 * Resolves every listed name to its descriptor.
 * @param dependencies - The list form.
 * @returns Declarations by full name.
 * @param ownerId - Stored ID of the descriptor that lists them, for a whole-service entry of its own service.
 * @throws DependencyNotConfiguredError naming a whole service, constants or prompt nothing is bound to, or an event-only function.
 */
export function resolveLists(
  dependencies: Readonly<Record<string, unknown>>,
  ownerId?: string,
): ResolvedLists {
  const declarations: Record<string, Record<string, DependencyRefLike>> = {};
  const values = { constants: {} as Record<string, object>, prompts: {} as Record<string, object> };
  let database = false;
  const hooks: string[] = [];
  for (const [kind, list] of Object.entries(dependencies)) {
    if (!Array.isArray(list)) continue;
    // A hook is no descriptor: the export of its service implements it (design D7).
    if (kind === "hooks") {
      hooks.push(...(list as readonly string[]));
      continue;
    }
    if (kind === "databases") {
      const services: Record<string, DependencyRefLike> = {};
      for (const name of list as readonly string[]) {
        if (name === "database") database = true;
        else services[name] = { ref: { kind: "service", id: name } } as DependencyRefLike;
      }
      declarations.databases = services;
      continue;
    }
    const descriptorKind = LISTED_KINDS[kind];
    if (descriptorKind === undefined) continue;
    const named: Record<string, object> = {};
    for (const entry of list as readonly string[]) {
      const found = descriptorsNamed(descriptorKind, entry, ownerId);
      // An application binds every descriptor by name; a test that invokes a function directly may
      // load none of them. A single name then stands for itself, served by a client the test passes
      // and reported as not configured when it passes none.
      if (found.length === 0 && entry.includes(".") && kind !== "constants" && kind !== "prompts") {
        named[entry] = { ref: { kind: descriptorKind, id: entry } };
        continue;
      }
      // A whole service, constants or prompt nothing is bound to, and an event-only function, which
      // cannot be called, have no client; `relkit check` reports each before this runs.
      if (
        found.length === 0 ||
        (kind === "functions" && found.some(([, item]) => isEventOnly(item)))
      )
        throw new DependencyNotConfiguredError(kind as DependencyCategory, entry);
      for (const [name, descriptor] of found) named[name] = descriptor;
    }
    if (kind === "constants" || kind === "prompts") values[kind] = named;
    else declarations[kind] = named as Record<string, DependencyRefLike>;
  }
  return { declarations: declarations as DependencyDeclarations, values, database, hooks };
}

/**
 * Nests clients built under full names by service, then word.
 * @param clients - Guarded client maps keyed by `<service>.<word>`.
 * @param declarations - The resolved declarations, which list the names.
 * @returns Client maps keyed by service, each guarded at both levels.
 */
export function nestClients(
  clients: DependencyClientMaps,
  declarations: DependencyDeclarations,
): Readonly<Record<string, unknown>> {
  return Object.fromEntries(
    Object.entries(clients).map(([category, map]) => {
      if (category === "databases") return [category, map];
      const names = Object.keys(declarations[category as DependencyCategory] ?? {});
      return [
        category,
        nestByService(
          category as DependencyCategory,
          names,
          (name) => (map as Record<string, unknown>)[name],
        ),
      ];
    }),
  );
}

/**
 * Client sources given by kind, service and name (design D16), such as
 * `{ cache: { orders: { prices: fake } } }`, keyed by the full name the list form builds under.
 * @param sources - Client sources; a source keyed by full name or stored ID wins.
 * @param declarations - The resolved list form.
 * @returns The sources with each nested one also under its full name.
 */
export function flattenSources(
  sources: Readonly<Record<string, Readonly<Record<string, unknown>> | undefined>> | undefined,
  declarations: DependencyDeclarations,
): Readonly<Record<string, Readonly<Record<string, unknown>>>> | undefined {
  if (sources === undefined) return undefined;
  const flat: Record<string, Record<string, unknown>> = {};
  for (const [category, given] of Object.entries(sources)) {
    if (given === undefined) continue;
    const entries: Record<string, unknown> = { ...given };
    const declared = (declarations as Readonly<Record<string, object | undefined>>)[category] ?? {};
    for (const name of Object.keys(declared)) {
      const dot = name.indexOf(".");
      if (dot < 0) continue;
      const service = given[name.slice(0, dot)] as Readonly<Record<string, unknown>> | undefined;
      const word = name.slice(dot + 1);
      if (
        !Object.hasOwn(entries, name) &&
        service !== null &&
        typeof service === "object" &&
        Object.hasOwn(service, word)
      )
        entries[name] = service[word];
    }
    flat[category] = entries;
  }
  return flat;
}
