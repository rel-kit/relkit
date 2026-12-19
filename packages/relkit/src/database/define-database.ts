/**
 * `defineDatabase`: registers entities under repository names and names the `database` entry the
 * service opens from. It is pure: it validates the declaration and builds the graph capability
 * from the entities' records, and opens nothing, so `relkit check` and `relkit build` can evaluate
 * it. `activateDatabaseService` opens it.
 */
import { createDescriptorBase } from "../contracts/descriptor.js";
import { createUnboundIdentity } from "../invocation/identity-resolve.js";
import { entityRuntimeOf, isEntity } from "./define-entity.js";
import type {
  DatabaseCapability,
  DatabaseEntityNode,
  DatabaseService,
  DefineDatabaseOptions,
  EntityMap,
} from "./define-database.types.js";
import type { AnyField } from "./fields.types.js";
import type { AnyEntity } from "./entity.types.js";
import { importedEntitiesOf } from "./imported-entities.js";

const DATABASE_RUNTIME = Symbol.for("relkit.database.service");
const OPTION_NAMES = new Set(["entities", "connection", "default", "id", "extend"]);
const REMOVED: Readonly<Record<string, string>> = {
  client:
    "the database service opens from its `database` entry in defineApp, such as database: { default: postgres() }",
  dispose: "RelKit closes the connection of the `database` entry",
  schema: "register entities with entities: { users: User }",
  models: "add methods with extend on defineEntity",
  overrides: "replace a method under its own name in extend",
};

/** The run-time record of a database service. */
export interface DatabaseServiceRuntime {
  /** The entities, by repository name. */
  readonly entities: EntityMap;
  /** Service-level `extend` callbacks, by repository name. */
  readonly extend: Readonly<Record<string, (repo: object) => object>>;
  /** The accessors of entities that imported services added (Labs); absent when there are none. */
  readonly imported?: ReadonlySet<string>;
}

/**
 * Declares a database service.
 * @typeParam Entities - The registered entities.
 * @typeParam Extend - The service-level `extend` callbacks.
 * @param options - The entities, and the entry, default and id options.
 * @returns The frozen service declaration; nothing is opened.
 * @throws TypeError for an empty or invalid entity map, a removed or unknown option, or an
 * `extend` key that names no entity.
 * @example
 * ```ts
 * import { defineDatabase, defineEntity } from "relkit/database";
 *
 * const User = defineEntity("User", (t) => ({ id: t.id(), email: t.string().unique() }));
 * const database = defineDatabase({ entities: { users: User }, default: true });
 * console.assert(database.capability.kind === "database");
 * ```
 * @category Database
 * @since 0.13.0
 */
export function defineDatabase<const Entities extends EntityMap, Extend = {}>(
  options: DefineDatabaseOptions<Entities, Extend>,
): DatabaseService<Entities, Extend> {
  validate(options);
  const entities = Object.freeze({ ...options.entities });
  const extend = Object.freeze({ ...(options.extend ?? {}) }) as DatabaseServiceRuntime["extend"];
  const capability: DatabaseCapability = Object.freeze({
    kind: "database",
    opensFrom: "database",
    ...(options.connection === undefined ? {} : { connection: options.connection }),
    ...(options.default === true ? { default: true as const } : {}),
    // Imported services' entities are added by the check, which binds each import (Labs).
    entities: Object.freeze(
      Object.entries(entities).map(([name, entity]) => entityNode(name, entity, extend[name])),
    ),
  });
  const descriptor: Record<string, unknown> = {
    ...createDescriptorBase("service", options.id ?? createUnboundIdentity()),
    capability,
  };
  Object.defineProperty(descriptor, DATABASE_RUNTIME, {
    value: Object.freeze({ entities, extend }),
  });
  return Object.freeze(descriptor) as unknown as DatabaseService<Entities, Extend>;
}

/**
 * Reads the run-time record of a database service.
 * @param value - A value returned by {@link defineDatabase}.
 * @returns The record.
 * @throws TypeError when the value is not a database service.
 */
export function databaseRuntimeOf(value: object): DatabaseServiceRuntime {
  const runtime = (value as Record<PropertyKey, DatabaseServiceRuntime | undefined>)[
    DATABASE_RUNTIME
  ];
  if (runtime === undefined) throw new TypeError("Expected a database service from defineDatabase");
  const imported = importedEntitiesOf(value);
  if (imported.size === 0) return runtime;
  const added = Object.fromEntries(
    [...imported].map(([accessor, entry]) => [accessor, entry.entity as AnyEntity]),
  );
  return Object.freeze({
    entities: Object.freeze({ ...runtime.entities, ...added }),
    extend: runtime.extend,
    imported: new Set(imported.keys()),
  });
}

/**
 * Validates the authored options.
 * @param options - The options.
 * @returns Void after validation.
 */
function validate(options: object): void {
  if (typeof options !== "object" || options === null)
    throw new TypeError("defineDatabase needs options");
  for (const key of Object.keys(options)) {
    if (key in REMOVED) throw new TypeError(`defineDatabase ${key} is removed: ${REMOVED[key]}`);
    if (!OPTION_NAMES.has(key))
      throw new TypeError(`defineDatabase has an unknown option "${key}"`);
  }
  const record = options as DefineDatabaseOptions<EntityMap, Record<string, object>>;
  const entries = Object.entries(record.entities ?? {});
  if (entries.length === 0) throw new TypeError("defineDatabase needs entities: { users: User }");
  for (const [name, entity] of entries)
    if (!isEntity(entity))
      throw new TypeError(`defineDatabase entity "${name}" is not from defineEntity`);
  const registered = new Set(entries.map(([, entity]) => entityRuntimeOf(entity).name));
  for (const [name, entity] of entries)
    for (const read of entityRuntimeOf(entity).view?.reads ?? [])
      if (!registered.has(read))
        throw new TypeError(
          `defineDatabase view "${name}" reads ${read}, which this service does not register`,
        );
  if (
    record.connection !== undefined &&
    (typeof record.connection !== "string" || record.connection === "")
  )
    throw new TypeError("defineDatabase connection must name a database entry");
  if (record.default !== undefined && typeof record.default !== "boolean")
    throw new TypeError("defineDatabase default must be a boolean");
  for (const [name, callback] of Object.entries(record.extend ?? {})) {
    if (!(name in record.entities))
      throw new TypeError(`defineDatabase extend names no entity "${name}"`);
    if (typeof callback !== "function")
      throw new TypeError(`defineDatabase extend.${name} must be a callback`);
  }
}

/**
 * The graph node of one registered entity.
 * @param name - The repository name.
 * @param entity - The entity.
 * @param serviceExtend - The service's `extend` for it.
 * @returns A node that holds no ORM object.
 */
function entityNode(
  name: string,
  entity: object,
  serviceExtend: object | undefined,
): DatabaseEntityNode {
  const record = entityRuntimeOf(entity);
  const fields = Object.entries(record.fields).map(([field, entry]) => {
    if (typeof entry === "function") {
      const relation = (entry as () => { relation: string })().relation;
      return Object.freeze({ name: field, kind: relation, unique: false, primary: false });
    }
    const spec = (entry as AnyField).spec;
    return Object.freeze({
      name: field,
      kind: spec.kind,
      unique: spec.unique,
      primary: spec.primary,
    });
  });
  const methods =
    serviceExtend === undefined && record.extend === undefined ? [] : extendNames(record.extend);
  return Object.freeze({
    name,
    entity: record.name,
    table: record.table,
    fields: Object.freeze(fields),
    methods: Object.freeze(methods),
    ...(record.view === undefined
      ? {}
      : { view: Object.freeze({ kind: record.view.kind, reads: record.view.reads }) }),
  });
}

/**
 * Names the methods an `extend` callback returns, called with a repository whose methods only
 * record that they exist; nothing runs.
 * @param extend - The callback.
 * @returns Its method names, or none when it cannot be called without a session.
 */
function extendNames(extend: ((repo: object) => object) | undefined): string[] {
  if (extend === undefined) return [];
  try {
    return Object.keys(extend(new Proxy({}, { get: () => () => Promise.resolve(null) })));
  } catch {
    return [];
  }
}
