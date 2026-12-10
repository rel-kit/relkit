/** The aggregate helpers of the query builder's `select`. */
import type { Aggregate } from "./query-builder.types.js";

function aggregate<Kind extends Aggregate["aggregate"], Path extends string | undefined>(
  kind: Kind,
  field: Path,
): Aggregate<Kind, Path> {
  return Object.freeze({ aggregate: kind, field });
}

/**
 * Counts the rows of a group, or the rows where a field is not null.
 * @param field - A field; without one every row counts.
 * @returns The aggregate, for `select`.
 * @example
 * ```ts
 * import { count } from "relkit/database";
 *
 * console.assert(count().aggregate === "count");
 * ```
 * @category Database
 * @since 0.14.0
 */
export function count(): Aggregate<"count", undefined>;
export function count<Path extends string>(field: Path): Aggregate<"count", Path>;
export function count(field?: string): Aggregate<"count", string | undefined> {
  return aggregate("count", field);
}

/**
 * Adds up a numeric field; null over no rows.
 * @param field - A numeric field.
 * @returns The aggregate, for `select`.
 * @example
 * ```ts
 * import { sum } from "relkit/database";
 *
 * console.assert(sum("total").field === "total");
 * ```
 * @category Database
 * @since 0.14.0
 */
export function sum<Path extends string>(field: Path): Aggregate<"sum", Path> {
  return aggregate("sum", field);
}

/**
 * Averages a numeric field; null over no rows.
 * @param field - A numeric field.
 * @returns The aggregate, for `select`.
 * @example
 * ```ts
 * import { avg } from "relkit/database";
 *
 * console.assert(avg("total").aggregate === "avg");
 * ```
 * @category Database
 * @since 0.14.0
 */
export function avg<Path extends string>(field: Path): Aggregate<"avg", Path> {
  return aggregate("avg", field);
}

/**
 * The smallest value of a field; null over no rows.
 * @param field - A field.
 * @returns The aggregate, for `select`.
 * @example
 * ```ts
 * import { min } from "relkit/database";
 *
 * console.assert(min("total").aggregate === "min");
 * ```
 * @category Database
 * @since 0.14.0
 */
export function min<Path extends string>(field: Path): Aggregate<"min", Path> {
  return aggregate("min", field);
}

/**
 * The largest value of a field; null over no rows.
 * @param field - A field.
 * @returns The aggregate, for `select`.
 * @example
 * ```ts
 * import { max } from "relkit/database";
 *
 * console.assert(max("total").aggregate === "max");
 * ```
 * @category Database
 * @since 0.14.0
 */
export function max<Path extends string>(field: Path): Aggregate<"max", Path> {
  return aggregate("max", field);
}
