/**
 * The context a member of an import reads (design D9, Labs): the engine builds it under the
 * application's names (`context.cache.payments`), and the package's code reads its own
 * (`context.cache.moyasar`). Each client map gains the package's service names beside the
 * application's, `fail` maps an error name, and every other field, getters included, is kept.
 */
import type { ImportNameMap } from "./import-instance.js";
import { renamed } from "./import-instance.js";

/**
 * The package's view of a context.
 * @param context - The context the engine built.
 * @param map - Package service names to the application's.
 * @returns A frozen context with both names in each client map; the context itself when it is not
 * an object.
 */
export function packageContext(context: unknown, map: ImportNameMap): unknown {
  if (context === null || typeof context !== "object") return context;
  const properties = Object.getOwnPropertyDescriptors(context);
  for (const [key, property] of Object.entries(properties)) {
    if ("value" in property) property.value = packageValue(key, property.value, map);
    else if (property.get !== undefined) {
      const read = property.get;
      property.get = () => packageValue(key, read.call(context), map);
    }
  }
  return Object.freeze(Object.defineProperties({}, properties));
}

/** A field as the package reads it: `fail` maps the error's name, a client map gains its names. */
function packageValue(key: string, value: unknown, map: ImportNameMap): unknown {
  if (key === "fail" && typeof value === "function") {
    const fail = value as (name: string, data?: unknown) => never;
    return (name: string, data?: unknown) => fail(String(renamed(name, map)), data);
  }
  return hasMappedService(value, map) ? withPackageNames(value, map) : value;
}

/** Whether a field is a client map keyed by service that holds one of the import's services. */
function hasMappedService(value: unknown, map: ImportNameMap): value is object {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  for (const target of map.values()) if (Object.hasOwn(value, target)) return true;
  return false;
}

/** A client map with each mapped service also under the package's name. */
function withPackageNames(value: object, map: ImportNameMap): object {
  const copy: Record<string, unknown> = { ...(value as Readonly<Record<string, unknown>>) };
  for (const [own, target] of map)
    if (Object.hasOwn(value, target))
      copy[own] = (value as Readonly<Record<string, unknown>>)[target];
  return Object.freeze(copy);
}
