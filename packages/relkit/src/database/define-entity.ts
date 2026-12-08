/**
 * `defineEntity`: declares a table, its fields and relations, its unique keys and the `extend`
 * methods of its repository. The field callback runs once, here; relations stay behind `() =>` and
 * are resolved only when the database service opens. The returned entity is frozen and carries its
 * run-time record under a symbol that `entityRuntimeOf` reads; it loads no ORM code.
 */
import { entityIndexes } from "./entity-indexes.js";
import { entityFilters } from "./entity-filters.js";
import { entityLifecycleOptions } from "./entity-lifecycle-options.js";
import { fieldBuilder } from "./fields.js";
import { buildEntitySchemas } from "./entity-schema.js";
import type { Entity, FieldBuilder } from "./entity.types.js";
import type { AnyField, FieldMap } from "./fields.types.js";
import type { EntityOptions, EntityRuntime } from "./define-entity.types.js";
import type { EntityFilters } from "./entity-filters.types.js";
export type { EntityOptions, EntityRuntime } from "./define-entity.types.js";

const ENTITY_RUNTIME = Symbol.for("relkit.database.entity");
const OPTION_NAMES = new Set([
  ...["table", "columns", "uniques", "indexes", "filters", "hooks", "audit", "extend"],
]);

/**
 * Declares an entity.
 * @typeParam Name - The entity name.
 * @typeParam Fields - The field map the callback returns.
 * @typeParam Keys - The composite unique keys.
 * @typeParam Methods - The methods `extend` returns.
 * @typeParam Filters - The named filters.
 * @param name - The entity name, such as `User`; the table defaults to its snake-case plural.
 * @param fields - Receives the field builder `t` and returns the field map; relations go behind `() =>`.
 * @param options - Table name, column naming, unique keys, indexes and `extend`.
 * @returns The frozen entity.
 * @throws TypeError for an empty name, a field that is not built with `t`, no primary key, an
 * unknown option or a unique key that names no field.
 * @example
 * ```ts
 * import { defineEntity } from "relkit/database";
 *
 * const User = defineEntity("User", (t) => ({ id: t.id(), email: t.string().unique() }));
 * console.assert(User.name === "User");
 * ```
 * @category Database
 * @since 0.13.0
 */
export function defineEntity<
  const Name extends string,
  Fields extends FieldMap,
  const Keys extends readonly (readonly (keyof Fields & string)[])[] = readonly [],
  Methods = {},
  Filters extends EntityFilters<Entity<Name, Fields, Keys>> = {},
>(
  name: Name,
  fields: (t: FieldBuilder) => Fields,
  options?: EntityOptions<Name, Fields, Keys, Methods, Filters>,
): Entity<Name, Fields, Keys, Methods, Filters> {
  if (typeof name !== "string" || name === "") throw new TypeError("An entity needs a name");
  if (typeof fields !== "function")
    throw new TypeError(
      `Entity ${name} needs a field callback: defineEntity("${name}", (t) => ({ … }))`,
    );
  const settings = validateOptions(name, options ?? {});
  const map = Object.freeze({ ...fields(fieldBuilder) });
  validateFields(name, map, settings.uniques ?? []);
  const runtime: EntityRuntime = Object.freeze({
    name,
    fields: map,
    table: settings.table ?? tableName(name),
    columns: settings.columns ?? "snake_case",
    uniques: Object.freeze((settings.uniques ?? []).map((key) => Object.freeze([...key]))),
    ...entityIndexes(name, map, (settings as { indexes?: readonly unknown[] }).indexes ?? []),
    filters: entityFilters(name, (settings as { filters?: unknown }).filters),
    ...entityLifecycleOptions(name, settings as { hooks?: unknown; audit?: unknown }),
    ...(settings.extend === undefined ? {} : { extend: settings.extend }),
  });
  return entityValue(runtime) as Entity<Name, Fields, Keys, Methods, Filters>;
}

/**
 * Builds the frozen value of an entity or a view from its run-time record.
 * @param runtime - The record.
 * @returns The value, with `schema` built on first read.
 */
export function entityValue(runtime: EntityRuntime): object {
  const entity = {
    kind: "entity" as const,
    name: runtime.name,
    ...(runtime.view === undefined ? {} : { view: runtime.view.kind }),
  };
  Object.defineProperty(entity, ENTITY_RUNTIME, { value: runtime });
  // Built on first read, when every entity its relations name exists.
  let schemas: object | undefined;
  Object.defineProperty(entity, "schema", {
    enumerable: true,
    get: () => (schemas ??= buildEntitySchemas(entity)),
  });
  return Object.freeze(entity);
}

/**
 * Reads the run-time record of an entity.
 * @param value - A value returned by {@link defineEntity}.
 * @returns The record.
 * @throws TypeError when the value is not an entity.
 */
export function entityRuntimeOf(value: object): EntityRuntime {
  const runtime = (value as Record<PropertyKey, EntityRuntime | undefined>)[ENTITY_RUNTIME];
  if (runtime === undefined) throw new TypeError("Expected an entity from defineEntity");
  return runtime;
}

/**
 * Whether a value is an entity.
 * @param value - Any value.
 * @returns True for a value returned by {@link defineEntity}.
 */
export function isEntity(value: object | null | undefined): boolean {
  return typeof value === "object" && value !== null && ENTITY_RUNTIME in value;
}

/**
 * The default table name: the snake-case plural of the entity name.
 * @param name - The entity name.
 * @returns `User` → `users`, `OrderItem` → `order_items`.
 */
export function tableName(name: string): string {
  const snake = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  if (/(s|x|z|ch|sh)$/.test(snake)) return `${snake}es`;
  if (/[^aeiou]y$/.test(snake)) return `${snake.slice(0, -1)}ies`;
  return `${snake}s`;
}

/**
 * Rejects unknown options, such as the removed `override`.
 * @param name - The entity name, for messages.
 * @param options - The authored options.
 * @returns The options.
 */
function validateOptions<O extends object>(name: string, options: O): EntityOptionsRecord {
  if (typeof options !== "object" || options === null || Array.isArray(options))
    throw new TypeError(`Entity ${name} options must be an object`);
  for (const key of Object.keys(options))
    if (!OPTION_NAMES.has(key))
      throw new TypeError(
        `Entity ${name} has an unknown option "${key}"; replace a method in extend instead of override`,
      );
  const record = options as EntityOptionsRecord;
  if (record.table !== undefined && (typeof record.table !== "string" || record.table === ""))
    throw new TypeError(`Entity ${name} table must be a non-empty string`);
  if (
    record.columns !== undefined &&
    record.columns !== "preserve" &&
    record.columns !== "snake_case"
  )
    throw new TypeError(`Entity ${name} columns must be "preserve" or "snake_case"`);
  if (record.extend !== undefined && typeof record.extend !== "function")
    throw new TypeError(`Entity ${name} extend must be a callback: extend: (repo) => ({ … })`);
  return record;
}

/** The options as the run time reads them. */
type EntityOptionsRecord = Partial<
  Omit<
    EntityRuntime,
    "name" | "fields" | "indexes" | "vectorIndexes" | "filters" | "hooks" | "audit"
  >
>;

/**
 * Checks that every entry is a field or a relation thunk, that one field is the primary key, and
 * that each unique key names fields.
 * @param name - The entity name, for messages.
 * @param map - The field map.
 * @param uniques - The composite unique keys.
 * @returns Void after validation.
 */
function validateFields(
  name: string,
  map: FieldMap,
  uniques: readonly (readonly string[])[],
): void {
  let primary = 0;
  for (const [key, entry] of Object.entries(map)) {
    if (typeof entry === "function") continue;
    if (typeof entry !== "object" || entry === null || !("spec" in entry))
      throw new TypeError(
        `Entity ${name} field "${key}" is not a field: build it with t, and write a relation as () => t.belongsTo(…)`,
      );
    if ((entry as AnyField).spec.primary) primary += 1;
  }
  if (primary === 0) throw new TypeError(`Entity ${name} needs a primary key, such as id: t.id()`);
  for (const key of uniques)
    for (const field of key)
      if (!(field in map))
        throw new TypeError(`Entity ${name} unique key names no field "${field}"`);
}
