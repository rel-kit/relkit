/**
 * The context a member of an import reads (design D7, D9 and D12, Labs). The engine builds it under
 * the application's names (`context.cache.payments`); the package's code reads its own
 * (`context.cache.moyasar`). Each client map gains the package's service name beside the
 * application's and stays guarded, `fail` maps an error name, `hooks` calls the import's hook
 * functions, `props` holds the importer's props and `env` only the import's variables. Every other
 * field, getters included, is kept.
 */
import { DEPENDENCY_CATEGORIES } from "../engine/dependencies.js";
import type { DependencyCategory } from "../engine/dependencies.types.js";
import { guardedMap } from "../engine/dependency-clients-guard.js";
import { renamed } from "./import-instance.js";
import type { ImportNameMap, ImportVariable } from "./import-state.types.js";

/**
 * What the package's view of a context needs from its import.
 * @experimental
 */
export interface PackageView {
  /** Package service names to the application's. */
  readonly map: ImportNameMap;
  /** The application's service name. */
  readonly service: string;
  /** The package's service name. */
  readonly packageService: string;
  /** The importer's props. */
  readonly props: Readonly<Record<string, unknown>>;
  /** The import's variables. */
  readonly variables: readonly ImportVariable[];
  /** The words of the export's hooks. */
  readonly hooks: readonly string[];
}

const CATEGORIES: ReadonlySet<string> = new Set(DEPENDENCY_CATEGORIES);

/**
 * The package's view of a context.
 * @param context - The context the engine built.
 * @param view - The import.
 * @returns A frozen context in the package's names; the value itself when it is not an object.
 * @experimental
 */
export function packageContext(context: unknown, view: PackageView): unknown {
  if (context === null || typeof context !== "object") return context;
  const source = context as Readonly<Record<string, unknown>>;
  const properties = Object.getOwnPropertyDescriptors(context);
  for (const [key, property] of Object.entries(properties)) {
    if ("value" in property) property.value = packageValue(key, property.value, view);
    else if (property.get !== undefined) {
      const read = property.get;
      property.get = () => packageValue(key, read.call(context), view);
    }
  }

  properties["props"] = { value: view.props, enumerable: true };
  properties["env"] = { get: () => importEnv(source["env"], view), enumerable: true };
  if (view.hooks.length > 0)
    properties["hooks"] = { get: () => hookClients(source["functions"], view), enumerable: true };
  return Object.freeze(Object.defineProperties({}, properties));
}

/** A field as the package reads it: `fail` maps the error's name, a client map gains its name. */
function packageValue(key: string, value: unknown, view: PackageView): unknown {
  if (key === "fail" && typeof value === "function") {
    const fail = value as (name: string, data?: unknown) => never;
    return (name: string, data?: unknown) => fail(String(renamed(name, view.map)), data);
  }
  if (!CATEGORIES.has(key) || value === null || typeof value !== "object") return value;
  const clients = value as Readonly<Record<string, unknown>>;
  if (!Object.hasOwn(clients, view.service)) return value;
  return guardedMap(key as DependencyCategory, {
    ...clients,
    [view.packageService]: clients[view.service],
  });
}

/** The import's variables, each read from the application variable that holds it. */
function importEnv(env: unknown, view: PackageView): Readonly<Record<string, unknown>> {
  const values = (env ?? {}) as Readonly<Record<string, unknown>>;
  return Object.freeze(
    Object.fromEntries(view.variables.map((variable) => [variable.name, values[variable.source]])),
  );
}

/** `hooks.<package service>.<word>`: each calls the import's hook function of that word. */
function hookClients(functions: unknown, view: PackageView): Readonly<Record<string, unknown>> {
  const all = (functions ?? {}) as Readonly<Record<string, unknown>>;
  const own = (Object.hasOwn(all, view.service) ? all[view.service] : {}) as Readonly<
    Record<string, unknown>
  >;
  const clients = Object.fromEntries(
    view.hooks.filter((word) => Object.hasOwn(own, word)).map((word) => [word, own[word]]),
  );
  return guardedMap("functions", { [view.packageService]: guardedMap("functions", clients) });
}
