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
 * declare const database: object;
 * const em = entityManager(database);
 * void em.createQueryBuilder;
 * ```
 * @category Database
 * @since 0.13.0
 */
export function entityManager(database: object): SqlEntityManager {
  return sessionOf(database).entityManager();
}

export * from "@mikro-orm/core";
export { SqlEntityManager, QueryBuilder } from "@mikro-orm/sql";
