/**
 * The filter and key rules of the repository, applied by RelKit before any statement runs. A read
 * drops `undefined` values from the top level of its `where`; a write fails on them. `update`,
 * `delete` and `upsert` take exactly one complete primary or unique key; anything else fails with
 * the entity and field names, never the values.
 */
import type { EntityRuntime } from "./define-entity.types.js";
import { databaseError, type DatabaseErrorCode } from "./database-errors.js";
import type { AnyField } from "./fields.types.js";
import { checkWhereOperators } from "./where-operators.js";

/** A filter as the run time sees it. */
export type FilterRecord = Readonly<Record<string, FilterValue>>;

/** One value of a filter. */
type FilterValue = string | number | bigint | boolean | Date | null | undefined | object;

/**
 * Checks a read filter's operators, then drops the keys whose value is `undefined`, recursively
 * inside `$and`, `$or` and `$not`.
 * @param where - The read filter.
 * @param entity - The entity it filters, named in a failure.
 * @returns A new filter without them.
 * @throws DatabaseError `RELKIT_DB_WHERE_OPERATOR` for a `$` key RelKit does not declare.
 */
export function readFilter(where: FilterRecord | undefined, entity: string): FilterRecord {
  checkWhereOperators(where, entity);
  return defined(where);
}

/**
 * Drops the keys whose value is `undefined`, recursively inside `$and`, `$or` and `$not`.
 * @param where - The read filter.
 * @returns A new filter without them.
 */
function defined(where: FilterRecord | undefined): FilterRecord {
  const result: Record<string, FilterValue> = {};
  for (const [key, value] of Object.entries(where ?? {})) {
    if (value === undefined) continue;
    if ((key === "$and" || key === "$or") && Array.isArray(value))
      result[key] = value.map((part: FilterRecord) => defined(part));
    else if (key === "$not" && typeof value === "object" && value !== null)
      result[key] = defined(value as FilterRecord);
    else result[key] = value;
  }
  return result;
}

/**
 * Fails a bulk write whose filter holds `undefined`.
 * @param record - The entity.
 * @param where - The filter.
 * @returns The filter.
 * @throws DatabaseError `RELKIT_DB_FILTER_UNDEFINED`.
 */
export function bulkFilter(record: EntityRuntime, where: FilterRecord): FilterRecord {
  const names = Object.entries(where ?? {})
    .filter(([, value]) => value === undefined)
    .map(([key]) => key);
  if (names.length > 0)
    throw databaseError(
      "RELKIT_DB_FILTER_UNDEFINED",
      `${record.name} where holds undefined for ${names.join(", ")}; nothing was written`,
      record.name,
    );
  return where;
}

/**
 * The candidate keys of an entity: the primary key, each unique field, each composite unique key.
 * @param record - The entity.
 * @returns Sorted, comma-joined field lists.
 */
function candidateKeys(record: EntityRuntime): readonly string[] {
  const primary: string[] = [];
  const keys: string[] = [];
  for (const [name, entry] of Object.entries(record.fields)) {
    if (typeof entry === "function") continue;
    const spec = (entry as AnyField).spec;
    if (spec.primary) primary.push(name);
    else if (spec.unique) keys.push(name);
  }
  return [
    primary.sort().join(","),
    ...keys,
    ...record.uniques.map((key) => [...key].sort().join(",")),
  ];
}

/**
 * Checks that a write's `where` is one complete key with defined values.
 * @param record - The entity.
 * @param where - The filter.
 * @param code - `RELKIT_DB_WRITE_KEY` for update and delete, `RELKIT_DB_UPSERT_KEY` for upsert.
 * @returns The filter's field names.
 * @throws DatabaseError with `code` when it is not.
 */
export function keyFilter(
  record: EntityRuntime,
  where: FilterRecord,
  code: Extract<DatabaseErrorCode, "RELKIT_DB_WRITE_KEY" | "RELKIT_DB_UPSERT_KEY">,
): readonly string[] {
  const names = Object.keys(where ?? {}).sort();
  const defined = names.every((name) => where[name] !== undefined && where[name] !== null);
  const plain = names.every(
    (name) => typeof where[name] !== "object" || where[name] instanceof Date,
  );
  if (!defined || !plain || !candidateKeys(record).includes(names.join(",")))
    throw databaseError(
      code,
      `${record.name} where must be one complete primary or unique key with defined values; got ${names.join(", ") || "no fields"}`,
      record.name,
    );
  return names;
}

/**
 * On MySQL, fails an upsert whose `create` sets a key column outside its `where` key, because
 * `on duplicate key update` would act on whichever key conflicts.
 * @param record - The entity.
 * @param keyNames - The `where` key's fields.
 * @param create - The insert values.
 * @returns Void when no other key column is set.
 * @throws DatabaseError `RELKIT_DB_UPSERT_KEY`.
 */
export function mysqlUpsertKeys(
  record: EntityRuntime,
  keyNames: readonly string[],
  create: FilterRecord,
): void {
  const outside = candidateKeys(record)
    .flatMap((key) => key.split(","))
    .filter((name) => name !== "" && !keyNames.includes(name) && create[name] !== undefined);
  if (outside.length > 0)
    throw databaseError(
      "RELKIT_DB_UPSERT_KEY",
      `${record.name} upsert on MySQL sets key fields outside where: ${[...new Set(outside)].join(", ")}`,
      record.name,
    );
}
