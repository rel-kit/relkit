/**
 * Instances of an export's members (design D8 and D9, Labs). An instance is the member defined again
 * by its own factory, with the options the factory kept: its `id` is the import's name for it, every
 * name the options store is rewritten through the import's name map, and its handler is wrapped so the
 * context it receives shows the package's service names. The package's own descriptor is never bound.
 */
import { keptDefinitionOf } from "../invocation/kept-definition.js";
import type { ExportMember } from "./export-members.js";

/** Service names: the package's own on the left, the application's on the right. */
export type ImportNameMap = ReadonlyMap<string, string>;

/** The option keys that store names of other descriptors, rewritten through the name map. */
const NAMED_KEYS = new Set([
  "dependencies",
  "errors",
  "task",
  "tools",
  "target",
  "event",
  "events",
]);

/**
 * Defines an instance of a member for an import.
 * @param member - The package's member.
 * @param map - The import's name map.
 * @param wrapContext - Gives a handler the context it reads: the package's names inside.
 * @returns The instance, named `<service>.<word>` with the import's service.
 * @throws TypeError when the member was not made by a factory that keeps its definition.
 */
export function instantiateMember(
  member: ExportMember,
  map: ImportNameMap,
  wrapContext: (context: unknown) => unknown,
): object {
  const kept = keptDefinitionOf(member.descriptor);
  if (kept === undefined)
    throw new TypeError(
      `${member.name} cannot be imported: its ${member.kind} was not made by a RelKit define function.`,
    );
  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(kept.options))
    options[key] = NAMED_KEYS.has(key) ? renamed(value, map) : value;
  options["id"] = renamed(member.name, map);
  const handler = kept.options["handler"];
  if (typeof handler === "function")
    options["handler"] = function importedHandler(this: unknown, ...args: unknown[]) {
      return (handler as (...values: unknown[]) => unknown).apply(
        this,
        args.map((value, index) => (index === 1 ? wrapContext(value) : value)),
      );
    };
  return kept.define(options as never);
}

/**
 * Rewrites the names a value stores: a string that is a mapped service or one of its names, in plain
 * lists and records; descriptors, schemas and functions are kept as they are.
 * @param value - An option value.
 * @param map - The import's name map.
 * @returns The value with each name of the package's services under the application's.
 */
export function renamed(value: unknown, map: ImportNameMap): unknown {
  if (typeof value === "string") {
    const dot = value.indexOf(".");
    const service = map.get(dot === -1 ? value : value.slice(0, dot));
    return service === undefined ? value : `${service}${dot === -1 ? "" : value.slice(dot)}`;
  }
  if (Array.isArray(value)) return value.map((entry) => renamed(entry, map));
  if (!isPlainRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, renamed(entry, map)]),
  );
}

/** A record written as an object literal, not a descriptor or a schema. */
function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) return false;
  const record = value as Readonly<Record<string, unknown>>;
  return typeof record["kind"] !== "string" && record["~standard"] === undefined;
}
