/** A Kysely SQLite dialect on `bun:sqlite`; `reader` comes from the statement's column count. */
import { SqliteDialect } from "kysely";
// @ts-ignore bun only
import { Database } from "bun:sqlite";

export class BunSqliteDialect extends SqliteDialect {
  constructor(path: string) {
    super({
      database: () => {
        const db = new Database(path);
        return {
          prepare(sql: string) {
            const statement = db.prepare(sql);
            return {
              reader: statement.columnNames.length > 0,
              all: (params: readonly unknown[]) => statement.all(...(params as never[])),
              run: (params: readonly unknown[]) => statement.run(...(params as never[])),
              get: (params: readonly unknown[]) => statement.get(...(params as never[])),
              iterate: (params: readonly unknown[]) => statement.iterate(...(params as never[])),
            };
          },
          close() {
            db.close();
          },
        } as never;
      },
    });
  }
}
