/**
 * The context a member of an import reads (design D7, D9 and D12, Labs). The engine builds it under
 * the application's names (`context.cache.payments`); the package's code reads its own
 * (`context.cache.moyasar`). Each client map gains the package's service name beside the
 * application's and stays guarded, `fail` maps an error name, `hooks` calls the import's hook
 * functions, `props` holds the importer's props and `env` only the import's variables; a test's props
 * and hook replacements (design D21) take the place of the importer's. Every other field, getters
 * included, is kept.
 */
import { importedRepositoriesOf } from "../database/imported-entities.js";
import { renamed } from "./import-names.js";
import type { ImportNameMap, ImportVariable } from "./import-state.types.js";
import { testHookOf, testPropsOf } from "./service-test-values.js";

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
  /** Validates the props a test gives in place of the importer's (design D21). */
  readonly testProps?: (
    given: Readonly<Record<string, unknown>>,
  ) => Readonly<Record<string, unknown>>;
  /** The import's variables. */
  readonly variables: readonly ImportVariable[];
  /** The words of the export's hooks. */
  readonly hooks: readonly string[];
  /** The import's entities, read when a member reaches the database. */
  readonly entities?: () => readonly { readonly key: string; readonly accessor: string }[];
  /** What the mounting call keeps for its members beside the props. */
  readonly settings?: object | undefined;
}

/** The field of a member's context that holds its mount. */
const MOUNT = Symbol.for("relkit.mount");

/**
 * The settings the mounting call keeps for its members.
 * @param context - The context a member's handler received.
 * @returns The settings; undefined for a mount without any, or a context no mount made.
 * @experimental
 */
export function mountSettingsOf(context: object): object | undefined {
  return mountOf(context)?.settings;
}

/**
 * The application's name of the service a member is mounted in.
 * @param context - The context a member's handler received.
 * @returns The service's name; undefined for a context no mount with settings made.
 * @experimental
 */
export function mountedServiceOf(context: object): string | undefined {
  return mountOf(context)?.service;
}

function mountOf(context: object) {
  return Reflect.get(context, MOUNT) as
    { readonly service: string; readonly settings: object } | undefined;
}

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

  // A test's props and hook replacements (design D21) take the place of the importer's.
  const given = view.testProps === undefined ? undefined : testPropsOf(source, view.service);
  properties["props"] =
    given === undefined
      ? { value: view.props, enumerable: true }
      : { get: () => view.testProps!(given), enumerable: true };
  properties["env"] = { get: () => importEnv(source["env"], view), enumerable: true };
  const entities = view.entities?.() ?? [];
  if (entities.length > 0) {
    // Only the import's own entities, under the package's keys, with their writing repositories.
    properties["database"] = {
      get: () => ownDatabase(source, "database", entities),
      enumerable: true,
    };
    properties["databases"] = {
      get: () => ownDatabases(source, entities),
      enumerable: true,
    };
  }
  if (view.hooks.length > 0)
    properties["hooks"] = { get: () => hookClients(source, view), enumerable: true };
  const own = Object.defineProperties({}, properties);
  if (view.settings !== undefined)
    Object.defineProperty(own, MOUNT, {
      value: { service: view.service, settings: view.settings },
    });
  return Object.freeze(own);
}

/** A field as the package reads it: `fail` maps the error's name, a client map gains its name. */
function packageValue(key: string, value: unknown, view: PackageView): unknown {
  if (key === "fail" && typeof value === "function") {
    const fail = value as (name: string, data?: unknown) => never;
    return (name: string, data?: unknown) => fail(String(renamed(name, view.map)), data);
  }
  // A client map is any record holding the import's service or a sibling's; others are kept.
  if (value === null || typeof value !== "object") return value;
  const aliases = new Map([...view.map].filter(([, service]) => Object.hasOwn(value, service)));
  return aliases.size === 0 ? value : aliased(value, aliases);
}

/**
 * The map read through the package's names for the application's keys. Every other read goes to
 * the map itself, so the engine's guard still refuses a client the member does not declare.
 */
function aliased(map: object, aliases: ReadonlyMap<string, string>): object {
  const read = (name: string | symbol) =>
    Reflect.get(map, typeof name === "string" ? (aliases.get(name) ?? name) : name);
  const isAlias = (name: string | symbol) => typeof name === "string" && aliases.has(name);
  return new Proxy(Object.create(null) as object, {
    get: (_target, name) => read(name),
    has: (_target, name) => isAlias(name) || Reflect.has(map, name),
    ownKeys: () => [...new Set([...Reflect.ownKeys(map), ...aliases.keys()])],
    getOwnPropertyDescriptor: (_target, name) =>
      isAlias(name) || Reflect.getOwnPropertyDescriptor(map, name) !== undefined
        ? { value: read(name), enumerable: true, configurable: true, writable: false }
        : undefined,
  });
}

/** The import's variables, each read from the application variable that holds it. */
function importEnv(env: unknown, view: PackageView): Readonly<Record<string, unknown>> {
  const values = (env ?? {}) as Readonly<Record<string, unknown>>;
  return Object.freeze(
    Object.fromEntries(view.variables.map((variable) => [variable.name, values[variable.source]])),
  );
}

/**
 * `hooks.<package service>.<word>`: each calls the import's hook function of that word, or the
 * test's replacement of that hook.
 */
function hookClients(
  source: Readonly<Record<string, unknown>>,
  view: PackageView,
): Readonly<Record<string, unknown>> {
  const all = (source["functions"] ?? {}) as Readonly<Record<string, unknown>>;
  const own = (Object.hasOwn(all, view.service) ? all[view.service] : {}) as Readonly<
    Record<string, unknown>
  >;
  const clients = Object.fromEntries(
    view.hooks
      .filter((word) => Object.hasOwn(own, word))
      .map((word) => [word, testHookOf(source, view.service, word) ?? own[word]]),
  );
  return Object.freeze({ [view.packageService]: refusingUndeclared(clients) });
}

/**
 * The hook clients, refusing a word the member does not declare as the engine refuses an undeclared
 * client, rather than reading `undefined`.
 */
function refusingUndeclared(clients: Record<string, unknown>): Readonly<Record<string, unknown>> {
  return new Proxy(Object.freeze(clients), {
    get(current, word, receiver) {
      if (typeof word === "string" && !Object.hasOwn(current, word))
        throw new TypeError(`Dependency "hooks.${word}" is not declared on this function`);
      return Reflect.get(current, word, receiver);
    },
  });
}

/** The database the import's entities were bound to, seen through the package's keys. */
function ownDatabase(
  source: Readonly<Record<string, unknown>>,
  key: string,
  entities: readonly { readonly key: string; readonly accessor: string }[],
): unknown {
  const database = Reflect.get(source, key);
  return holdsEntities(database, entities) ? databaseView(database, entities) : undefined;
}

/** `databases.<name>`: only a service that holds the import's entities. */
function ownDatabases(
  source: Readonly<Record<string, unknown>>,
  entities: readonly { readonly key: string; readonly accessor: string }[],
): Readonly<Record<string, unknown>> {
  const all = (Reflect.get(source, "databases") ?? {}) as Readonly<Record<string, unknown>>;
  return Object.freeze(
    Object.fromEntries(
      Object.keys(all)
        .filter((name) => holdsEntities(all[name], entities))
        .map((name) => [name, databaseView(all[name], entities)]),
    ),
  );
}

/** Whether a database context holds the writing repositories of the import's entities. */
function holdsEntities(
  database: unknown,
  entities: readonly { readonly accessor: string }[],
): boolean {
  return Object.hasOwn(importedRepositoriesOf(database), entities[0]!.accessor);
}

/**
 * A database context reduced to the import's entities, under the package's keys.
 * @param database - The context of the database the import is bound to.
 * @param entities - The import's entities.
 * @returns Their writing repositories and `transaction`.
 * @experimental
 */
export function databaseView(
  database: unknown,
  entities: readonly { readonly key: string; readonly accessor: string }[],
): object {
  const writers = importedRepositoriesOf(database);
  const run = database as {
    readonly transaction: <Value>(run: (tx: unknown) => Promise<Value> | Value) => Promise<Value>;
  };
  return Object.freeze({
    ...Object.fromEntries(entities.map((entity) => [entity.key, writers[entity.accessor]])),
    transaction: <Value>(callback: (tx: object) => Promise<Value> | Value) =>
      run.transaction((tx) => callback(databaseView(tx, entities))),
  });
}
