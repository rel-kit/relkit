/**
 * The Kysely SQLite dialect on `bun:sqlite` that a database service on a `sqlite()` entry opens
 * with on Bun. `bun:sqlite` statements have no `reader` flag, which Kysely reads to tell a query
 * that returns rows from one that does not; it is set from the statement's column count, which
 * covers `returning` and `pragma` without parsing SQL. One database handle is opened per dialect.
 */
import { Database } from "bun:sqlite";
import { SqliteDialect } from "kysely";

/** Parameters of one statement. */
type Parameters = readonly (string | number | bigint | boolean | null | Uint8Array)[];

/**
 * Opens a Kysely SQLite dialect on a `bun:sqlite` file.
 * @param path - The database file, or `:memory:`.
 * @returns The dialect for `@mikro-orm/sql`'s `SqliteDriver`.
 */
export function sqliteDialect(path: string): SqliteDialect {
  return new SqliteDialect({
    database: () => {
      const database = new Database(path, { create: true });
      return {
        prepare(text: string) {
          const statement = database.prepare(text);
          return {
            reader: statement.columnNames.length > 0,
            all: (parameters: Parameters) => statement.all(...(parameters as never[])),
            run: (parameters: Parameters) => statement.run(...(parameters as never[])),
            get: (parameters: Parameters) => statement.get(...(parameters as never[])),
            iterate: (parameters: Parameters) => statement.iterate(...(parameters as never[])),
          };
        },
        close: () => database.close(),
      } as never;
    },
  });
}
