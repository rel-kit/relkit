/**
 * Entity filters: the named `where` clauses an entity declares, checked when the entity is
 * defined and handed to MikroORM as its filters, which apply them to every read, count and relation
 * load of the entity. A filter whose `where` is a callback needs params; a call that turns it on
 * without them fails with `RELKIT_DB_FILTER_PARAMS` rather than reading every row. The writes that
 * MikroORM's filters do not reach, an `update … returning` statement and `findNearest`, get the
 * same conditions from {@link activeFilterWhere}.
 */
import { databaseError } from "./database-errors.js";
import { checkWhereOperators } from "./where-operators.js";
import type { EntityRuntime } from "./define-entity.types.js";
import type { EntityFilterRuntime, FilterSettings } from "./entity-filters.types.js";

/** A filter definition as MikroORM's `EntitySchema` reads it. */
interface OrmFilter {
  readonly name: string;
  readonly cond: object | ((params: object | undefined) => object);
  readonly default: boolean;
  /** RelKit checks the params itself, so MikroORM never fails on them first. */
  readonly args: false;
}

/**
 * Checks the `filters` option of an entity.
 * @param name - The entity name, for messages.
 * @param value - The authored option.
 * @returns The frozen filters.
 * @throws TypeError for a filter without a `where` object or callback, an `enabled` that is not a
 * boolean, or an unknown option: a misspelled `enabled` would leave the filter off.
 */
export function entityFilters(
  name: string,
  value: unknown,
): Readonly<Record<string, EntityFilterRuntime>> {
  if (value === undefined) return Object.freeze({});
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new TypeError(`Entity ${name} filters must be an object of named filters`);
  const result: Record<string, EntityFilterRuntime> = {};
  for (const [key, filter] of Object.entries(value)) {
    const where = (filter as { where?: unknown } | null)?.where;
    const enabled = (filter as { enabled?: unknown } | null)?.enabled ?? false;
    for (const option of Object.keys((filter as object | null) ?? {}))
      if (option !== "where" && option !== "enabled")
        throw new TypeError(
          `Entity ${name} filter "${key}" has an unknown option "${option}"; use where and enabled`,
        );
    if ((typeof where !== "object" || where === null) && typeof where !== "function")
      throw new TypeError(
        `Entity ${name} filter "${key}" needs a where: an object or a callback of its params`,
      );
    if (typeof enabled !== "boolean")
      throw new TypeError(`Entity ${name} filter "${key}" enabled must be true or false`);
    if (typeof where === "object") checkWhereOperators(where, name, `filter "${key}"`);
    result[key] = Object.freeze({
      where: where as EntityFilterRuntime["where"],
      enabled,
    });
  }
  return Object.freeze(result);
}

/**
 * The MikroORM filters of an entity.
 * @param record - The entity.
 * @returns Filter definitions by name, for `EntitySchema`.
 */
export function ormFilters(record: EntityRuntime): Record<string, OrmFilter> {
  const result: Record<string, OrmFilter> = {};
  for (const [name, filter] of Object.entries(record.filters))
    result[name] = {
      name,
      default: filter.enabled,
      args: false,
      cond:
        typeof filter.where === "function"
          ? (params) => resolveWhere(record, name, filter, params)
          : filter.where,
    };
  return result;
}

/**
 * The `filters` option of one MikroORM call: the context's params, then the call's own.
 * @param context - The params of `database.withFilters`.
 * @param call - The `filters` of the call.
 * @returns The option, or undefined when neither sets one.
 */
export function filterOption(
  context: FilterSettings | undefined,
  call: FilterSettings | undefined,
): FilterSettings | undefined {
  if (context === undefined && call === undefined) return undefined;
  return { ...context, ...call };
}

/**
 * The conditions of the entity's filters that a call turns on, for a statement MikroORM's filters
 * do not reach.
 * @param record - The entity.
 * @param params - The merged `filters` option.
 * @returns The conditions, one per active filter.
 * @throws DatabaseError `RELKIT_DB_FILTER_PARAMS` for an active callback filter without params.
 */
export function activeFilterWhere(
  record: EntityRuntime,
  params: FilterSettings | undefined,
): readonly object[] {
  const result: object[] = [];
  for (const [name, filter] of Object.entries(record.filters)) {
    const setting = params?.[name];
    const active = setting === undefined ? filter.enabled : setting !== false;
    if (!active) continue;
    const values = typeof setting === "object" ? setting : undefined;
    result.push(
      typeof filter.where === "function"
        ? resolveWhere(record, name, filter, values)
        : filter.where,
    );
  }
  return result;
}

/**
 * Adds the active filters' conditions to a `where`.
 * @param record - The entity.
 * @param where - The call's `where`.
 * @param params - The merged `filters` option.
 * @returns The `where`, alone or with the conditions under `$and`.
 */
export function withActiveFilters(
  record: EntityRuntime,
  where: object,
  params: FilterSettings | undefined,
): object {
  const conditions = activeFilterWhere(record, params);
  return conditions.length === 0 ? where : { $and: [...conditions, where] };
}

/**
 * Builds the `where` of a callback filter from its params.
 * @param record - The entity.
 * @param name - The filter name.
 * @param filter - The filter.
 * @param params - The params, when the call supplied them.
 * @returns The condition.
 * @throws DatabaseError `RELKIT_DB_FILTER_PARAMS` without params.
 */
function resolveWhere(
  record: EntityRuntime,
  name: string,
  filter: EntityFilterRuntime,
  params: object | undefined,
): object {
  if (typeof params !== "object" || params === null)
    throw databaseError(
      "RELKIT_DB_FILTER_PARAMS",
      `${record.name} filter "${name}" is on and needs params; pass them with database.withFilters({ ${name}: { … } }) or turn it off with filters: { ${name}: false }`,
      record.name,
    );
  const where = (filter.where as (params: object) => object)(params);
  checkWhereOperators(where, record.name, `filter "${name}"`);
  return where;
}
