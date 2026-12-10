/**
 * The `$` operators a `where` may hold: the declared `FieldOperators` on a field, and `$and`, `$or`
 * and `$not` around conditions. Any other `$` key would reach MikroORM, which knows more operators
 * than RelKit promises, so it fails with `RELKIT_DB_WHERE_OPERATOR` before any statement runs. The
 * check covers a repository read or bulk write, a filter's `where`, the query builder's `where`, and
 * a join condition.
 */
import { databaseError } from "./database-errors.js";

/** The keys of `FieldOperators`. */
const FIELD_OPERATORS: ReadonlySet<string> = new Set([
  "$eq",
  "$ne",
  "$in",
  "$nin",
  "$gt",
  "$gte",
  "$lt",
  "$lte",
  "$like",
  "$ilike",
  "$exists",
]);

/** The keys that combine conditions. */
const LOGICAL_OPERATORS: ReadonlySet<string> = new Set(["$and", "$or", "$not"]);

/**
 * Whether a value is a plain object a `where` nests, not a value compared whole.
 * @param value - A condition's value.
 * @returns True for an object literal.
 */
function isPlain(value: unknown): value is Readonly<Record<string, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value) as unknown;
  return prototype === Object.prototype || prototype === null;
}

/**
 * Fails on a `$` key a `where` does not declare.
 * @param where - The condition, as the caller passed it.
 * @param entity - The entity it filters, named in the message.
 * @param place - Where the condition was written, such as `where` or `filter "tenant"`.
 * @throws DatabaseError `RELKIT_DB_WHERE_OPERATOR`.
 */
export function checkWhereOperators(where: unknown, entity: string, place = "where"): void {
  const refuse = (key: string, path: string): never => {
    throw databaseError(
      "RELKIT_DB_WHERE_OPERATOR",
      `${entity} ${place} uses the operator ${key}${path === "" ? "" : ` on ${path}`}, which RelKit does not declare; use ${[...FIELD_OPERATORS].join(", ")} on a field, or $and, $or and $not`,
      entity,
    );
  };
  const condition = (value: unknown, path: string): void => {
    if (!isPlain(value)) return;
    for (const [key, item] of Object.entries(value)) {
      if (key === "$and" || key === "$or") {
        if (Array.isArray(item)) for (const part of item) condition(part, path);
      } else if (key === "$not") condition(item, path);
      else if (key.startsWith("$")) refuse(key, path);
      else field(item, path === "" ? key : `${path}.${key}`);
    }
  };
  const field = (value: unknown, path: string): void => {
    if (!isPlain(value)) return;
    for (const [key, item] of Object.entries(value)) {
      if (!key.startsWith("$")) condition({ [key]: item }, path);
      else if (LOGICAL_OPERATORS.has(key) || !FIELD_OPERATORS.has(key)) refuse(key, path);
    }
  };
  condition(where, "");
}
