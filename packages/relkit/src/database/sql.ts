/**
 * `sql` and `raw`: the statements `database.query` runs. Each `${value}` becomes a bound
 * parameter and is never joined into the text; `raw(text)` inserts trusted text, such as a table
 * name, and a nested `sql` statement is merged with its parameters. `compileStatement` turns a
 * statement into the text and parameter list MikroORM's `execute` takes, with `?` placeholders.
 */
import type { SqlParameter, SqlStatement } from "./sql.types.js";
export type { SqlParameter, SqlStatement } from "./sql.types.js";

const SQL = Symbol.for("relkit.database.sql");
const RAW = Symbol.for("relkit.database.raw");

/** Trusted text that `sql` inserts as it is. */
interface RawText {
  readonly [RAW]: string;
}

/**
 * Builds a statement for `database.query`; each interpolated value is sent as a parameter.
 * @typeParam Row - The row type the statement returns.
 * @param strings - The literal parts.
 * @param values - The interpolated values, `raw` text or nested statements.
 * @returns The frozen statement.
 * @example
 * ```ts
 * import { sql } from "relkit/database";
 *
 * const since = new Date("2026-01-01");
 * const statement = sql<{ status: string }>`select status from orders where created_at >= ${since}`;
 * console.assert(statement.text === "select status from orders where created_at >= ?");
 * ```
 * @category Database
 * @since 0.13.0
 */
export function sql<Row = Record<string, SqlParameter>>(
  strings: TemplateStringsArray,
  ...values: readonly (SqlParameter | RawText | SqlStatement)[]
): SqlStatement<Row> {
  let text = strings[0] ?? "";
  const parameters: SqlParameter[] = [];
  values.forEach((value, index) => {
    if (isRaw(value)) text += value[RAW];
    else if (isStatement(value)) {
      text += value.text;
      parameters.push(...value.parameters);
    } else {
      text += "?";
      parameters.push(value);
    }
    text += strings[index + 1] ?? "";
  });
  return Object.freeze({
    [SQL]: true,
    text,
    parameters: Object.freeze(parameters),
  }) as SqlStatement<Row>;
}

/**
 * Marks trusted text, such as a table or column name, to be inserted into a `sql` statement as it
 * is. Never pass user input.
 * @param text - The trusted text.
 * @returns A value `sql` inserts without a parameter.
 * @example
 * ```ts
 * import { raw, sql } from "relkit/database";
 *
 * console.assert(sql`select * from ${raw("orders")}`.text === "select * from orders");
 * ```
 * @category Database
 * @since 0.13.0
 */
export function raw(text: string): RawText {
  if (typeof text !== "string") throw new TypeError("raw needs a string");
  return Object.freeze({ [RAW]: text });
}

/**
 * Whether a value is a statement built with {@link sql}.
 * @param value - Any value.
 * @returns True for a statement.
 */
export function isStatement(value: object | SqlParameter | undefined): value is SqlStatement {
  return typeof value === "object" && value !== null && SQL in value;
}

/**
 * Whether a value is trusted text from {@link raw}.
 * @param value - Any value.
 * @returns True for raw text.
 */
function isRaw(value: object | SqlParameter): value is RawText {
  return typeof value === "object" && value !== null && RAW in value;
}
