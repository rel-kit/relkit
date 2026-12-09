/**
 * What the query builder reads from a database context: its session, the MikroORM schema of each
 * entity, the filter params of `database.withFilters`, and the two runners that turn a built query
 * into SQL. The context attaches them when it is bound, on the server side, so `relkit/database`
 * itself loads no MikroORM code.
 */
import type { EntitySchema } from "@mikro-orm/core";
import type { EntityRuntime } from "./define-entity.types.js";
import type { FilterSettings } from "./entity-filters.types.js";
import type { QueryRun } from "./query-builder-sql.js";
import type { QueryState } from "./query-builder.types.js";
import type { SessionPort } from "./session.types.js";

/** The property of a database context that holds its query source. */
export const QUERY = Symbol.for("relkit.database.query");

/** What the query builder reads from a database context. */
export interface QuerySource {
  readonly session: SessionPort;
  readonly schemas: ReadonlyMap<EntityRuntime, EntitySchema>;
  /** The filter params of `database.withFilters`. */
  readonly filters?: FilterSettings;
  /** Runs a built query and returns its rows. */
  readonly rows: (run: QueryRun, state: QueryState) => Promise<unknown[]>;
  /** Runs a built query and returns the number of rows `rows` returns without a page. */
  readonly count: (run: QueryRun, state: QueryState) => Promise<number>;
}

/**
 * The query source of a database context.
 * @param database - A database context.
 * @returns Its query source.
 * @throws TypeError for a value that is not a database context.
 */
export function querySourceOf(database: object): QuerySource {
  const source = (database as Record<PropertyKey, QuerySource | undefined>)[QUERY];
  if (source === undefined) throw new TypeError("Expected a database context");
  return source;
}
