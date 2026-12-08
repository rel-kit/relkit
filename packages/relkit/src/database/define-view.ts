/**
 * `defineView` (Labs): a read-only entity backed by a query. Its `kind` says how it is stored:
 * `"virtual"`, the default, runs the query as a subquery on each read; `"view"` is a database view
 * and `"materialized"` a Postgres materialized view, which migrations create from the query.
 * A view is registered in `entities` like an entity, its repository has only `findOne`,
 * `findOneOrFail`, `findMany` and `count` (and `refresh` for a materialized view), and the graph
 * records the entities its query reads.
 * @experimental Labs: views can change in any release.
 */
import { fieldBuilder } from "./fields.js";
import { entityRuntimeOf, entityValue, tableName } from "./define-entity.js";
import type { EntityRuntime, ViewKind } from "./define-entity.types.js";
import type { FieldBuilder } from "./entity.types.js";
import type { FieldMap } from "./fields.types.js";
import { isStatement } from "./sql.js";
import type { SqlStatement } from "./sql.types.js";
import type { View, ViewOptions } from "./define-view.types.js";
export type { View, ViewOptions, ViewRepository } from "./define-view.types.js";

const OPTION_NAMES = new Set(["query", "kind", "reads", "table", "columns"]);

/**
 * Declares a view.
 * @typeParam Name - The view name.
 * @typeParam Fields - The field map of its rows.
 * @typeParam Kind - How the view is stored; `"virtual"` when `kind` is left out.
 * @param name - The view name, such as `CustomerTotal`; its table defaults to the snake-case plural.
 * @param fields - Receives `t` and returns the fields of a row; a view needs no primary key.
 * @param options - The query, how it is stored and the entities it reads.
 * @returns The frozen view.
 * @throws TypeError for an empty name, a relation field, a query with parameters, an unknown
 * option or a `reads` entry that is not an entity.
 * @example
 * ```ts
 * import { defineView, sql } from "relkit/database";
 *
 * export const CustomerTotal = defineView(
 *   "CustomerTotal",
 *   (t) => ({ customerId: t.string(), total: t.float() }),
 *   { query: sql`select customer_id, sum(amount) as total from orders group by customer_id` },
 * );
 * ```
 * @category Database
 * @since 0.14.0
 * @experimental Labs: views can change in any release.
 */
export function defineView<
  const Name extends string,
  Fields extends FieldMap,
  const Kind extends ViewKind = "virtual",
>(
  name: Name,
  fields: (t: FieldBuilder) => Fields,
  options: ViewOptions<Kind>,
): View<Name, Fields, Kind> {
  if (typeof name !== "string" || name === "") throw new TypeError("A view needs a name");
  if (typeof fields !== "function")
    throw new TypeError(
      `View ${name} needs a field callback: defineView("${name}", (t) => ({ … }), { query })`,
    );
  if (typeof options !== "object" || options === null)
    throw new TypeError(`View ${name} needs options with a query`);
  for (const key of Object.keys(options))
    if (!OPTION_NAMES.has(key)) throw new TypeError(`View ${name} has an unknown option "${key}"`);
  const map = Object.freeze({ ...fields(fieldBuilder) });
  for (const [key, entry] of Object.entries(map))
    if (typeof entry === "function" || typeof entry !== "object" || !("spec" in entry))
      throw new TypeError(`View ${name} field "${key}" must be a plain field built with t`);
  const kind = viewKind(name, options.kind);
  // MikroORM identifies the rows of a database view by a key; a virtual entity needs none.
  if (
    kind !== "virtual" &&
    !Object.values(map).some((entry) => (entry as { spec: { primary: boolean } }).spec.primary)
  )
    throw new TypeError(
      `View ${name} is a database view and needs a primary key field, such as id: t.integer().primary()`,
    );
  const runtime: EntityRuntime = Object.freeze({
    name,
    fields: map,
    table: options.table ?? tableName(name),
    columns: options.columns ?? "snake_case",
    uniques: Object.freeze([]),
    indexes: Object.freeze([]),
    vectorIndexes: Object.freeze([]),
    filters: Object.freeze({}),
    view: Object.freeze({
      kind,
      expression: expressionOf(name, options.query),
      reads: Object.freeze(
        (options.reads ?? []).map((entity) => {
          if (typeof entity !== "object" || entity === null)
            throw new TypeError(`View ${name} reads must list entities`);
          return entityRuntimeOf(entity).name;
        }),
      ),
    }),
  });
  return entityValue(runtime) as View<Name, Fields, Kind>;
}

/**
 * The storage of a view.
 * @param name - The view name, for messages.
 * @param value - The `kind` option.
 * @returns The kind; `"virtual"` when it is left out.
 */
function viewKind(name: string, value: ViewOptions["kind"]): ViewKind {
  if (value === undefined) return "virtual";
  if (value === "virtual" || value === "view" || value === "materialized") return value;
  throw new TypeError(`View ${name} kind must be "virtual", "view" or "materialized"`);
}

/**
 * The SQL text of a view's query.
 * @param name - The view name, for messages.
 * @param query - A statement built with `sql`, without parameters, or plain SQL text.
 * @returns The text.
 */
function expressionOf(name: string, query: SqlStatement | string): string {
  if (typeof query === "string" && query.trim() !== "") return query;
  if (typeof query === "object" && query !== null && isStatement(query)) {
    if (query.parameters.length > 0)
      throw new TypeError(
        `View ${name} query cannot bind values: a view's query is stored in the database; write constants with raw()`,
      );
    return query.text;
  }
  throw new TypeError(`View ${name} needs a query: sql\`select …\``);
}

/**
 * The MikroORM options of a view (Labs): a virtual entity, a view or a materialized view.
 * @param record - The entity.
 * @returns The options; empty for a table.
 */
export function viewSchemaOptions(record: EntityRuntime): Readonly<Record<string, unknown>> {
  const view = record.view;
  if (view === undefined) return {};
  if (view.kind === "virtual") return { virtual: true, expression: view.expression };
  return {
    view: view.kind === "materialized" ? { materialized: true } : true,
    expression: view.expression,
  };
}
