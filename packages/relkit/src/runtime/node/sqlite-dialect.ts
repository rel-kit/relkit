/**
 * The Kysely SQLite dialect on `node:sqlite` that a database service on a `sqlite()` entry opens
 * with on Node: MikroORM's `NodeSqliteDialect` from `@mikro-orm/sql`, which needs no native addon.
 */
import { NodeSqliteDialect } from "@mikro-orm/sql";

/**
 * Opens a Kysely SQLite dialect on a `node:sqlite` file.
 * @param path - The database file, or `:memory:`.
 * @returns The dialect for `@mikro-orm/sql`'s `SqliteDriver`.
 */
export function sqliteDialect(path: string): NodeSqliteDialect {
  return new NodeSqliteDialect(path);
}
