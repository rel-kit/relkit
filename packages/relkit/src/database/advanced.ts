/**
 * `relkit/database/advanced`: MikroORM's own API for what the repositories do not cover, such as
 * the query builder. It is Labs: it can change in any release, and it follows MikroORM's rules,
 * so code that changes entities through it flushes itself.
 * @experimental
 */
import type { SqlEntityManager } from "@mikro-orm/sql";
import { sessionOf } from "./database-context.js";

/**
 * MikroORM's entity manager of a database context's session: the invocation's connection,
 * transaction and loaded rows.
 * @param database - `context.database`, `context.databases.<name>` or a `tx` of `transaction`.
 * @returns The entity manager.
 * @throws TypeError for a value that is not a database context.
 * @experimental
 * @example
 * ```ts
 * import { entityManager } from "relkit/database/advanced";
 *
 * // Inside a handler: the query builder of the invocation's session.
 * const latest = (database: object) =>
 *   entityManager(database).getConnection().execute("select 1 as one");
 * console.assert(typeof latest === "function");
 * ```
 * @category Database
 * @since 0.13.0
 */
export function entityManager(database: object): SqlEntityManager {
  return sessionOf(database).entityManager();
}

/**
 * MikroORM's own API, core and SQL layer, under one name: `orm.QueryBuilder`, `orm.raw` and the
 * rest. It follows MikroORM's documentation, at the version RelKit pins.
 * @experimental
 * @example
 * ```ts
 * import { orm } from "relkit/database/advanced";
 *
 * console.assert(typeof orm.raw === "function");
 * ```
 * @category Database
 * @since 0.13.0
 */
export * as orm from "./advanced-orm.js";
