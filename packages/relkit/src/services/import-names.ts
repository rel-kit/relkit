/**
 * Name rewriting for imports (design D7, Labs): a name of one of the package's services becomes the
 * application's name for it, through the import's name map.
 */
import type { ImportNameMap } from "./import-state.types.js";

/**
 * Rewrites the names a value stores: a string that is a mapped service or one of its names, a member
 * descriptor of the export written in place of its name, in plain lists and records; other
 * descriptors, schemas and functions are kept as they are.
 * @param value - An option value.
 * @param map - The import's name map.
 * @param names - Each member descriptor of the export, by its name in the package.
 * @returns The value with each name of the package's services under the application's.
 * @experimental
 */
export function renamed(
  value: unknown,
  map: ImportNameMap,
  names: ReadonlyMap<object, string> = new Map(),
): unknown {
  if (typeof value === "string") return renamedName(value, map);
  if (Array.isArray(value)) return value.map((entry) => renamed(entry, map, names));
  if (
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    names.has(value)
  )
    return renamedName(names.get(value) ?? "", map);
  if (!isPlainRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, renamed(entry, map, names)]),
  );
}

/** A name with its service mapped; others are kept. */
function renamedName(value: string, map: ImportNameMap): string {
  const dot = value.indexOf(".");
  if (dot === -1) return map.get(value) ?? value;
  const service = map.get(value.slice(0, dot));
  return service === undefined ? value : `${service}${value.slice(dot)}`;
}

/**
 * A record of any kind.
 * @param value - Any value.
 * @returns Whether it is a non-array object.
 * @experimental
 */
export function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A record written as an object literal, not a descriptor or a schema. */
function isPlainRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== Object.prototype && prototype !== null) return false;
  const record = value as Readonly<Record<string, unknown>>;
  return typeof record["kind"] !== "string" && record["~standard"] === undefined;
}

/**
 * Orders two strings by code unit, the same in every locale.
 * @param a - One string.
 * @param b - The other.
 * @returns Negative, zero or positive.
 * @experimental
 */
export function byCodeUnit(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
