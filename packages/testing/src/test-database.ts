/**
 * `createTestDatabase`: opens a database service of `relkit/database` on a fresh database of the
 * entry's kind with every table of its entities, for one test. A `sqlite()` entry gets in-memory
 * SQLite through the runtime's own driver (`bun:sqlite` on Bun, `node:sqlite` on Node); a
 * `postgres()` entry gets an embedded Postgres (PGlite, with pgvector loaded) that `@relkit/testing`
 * carries, so the application installs nothing and no service runs; a `mysql()` entry gets a fresh
 * database on the server of `MYSQL_URL`, and a `mongo()` entry one on the replica set of `MONGO_URL`. The caller closes it, which drops the database.
 */
import type { Database, DatabaseService } from "relkit/database";
import { activateDatabaseService } from "relkit/database/server";
import { openMysqlTestDatabase } from "./test-database-mysql.js";
import { openMongoTestDatabase } from "./test-database-mongo.js";

/** The kinds of test database. */
export type TestDatabaseKind = "sqlite" | "postgres" | "mysql" | "mongo";

/** Options of `createTestDatabase`. */
export interface TestDatabaseOptions {
  /** The kind of the entry the service opens from; `sqlite` when left out. */
  readonly kind?: TestDatabaseKind;
  /**
   * The server of a `mysql` or `mongo` test database; `MYSQL_URL` or `MONGO_URL` when left out.
   */
  readonly url?: string;
}

/**
 * An open test database of one service.
 * @typeParam S - The service.
 */
export interface TestDatabase<S> {
  /** The kind of database it runs on. */
  readonly dialect: TestDatabaseKind;
  /** The service's database, outside an invocation: each write commits on its own. */
  readonly context: Database<S>;
  /** Closes the connection and drops the database; later calls share the first. */
  readonly close: () => Promise<void>;
}

/**
 * The embedded Postgres driver: a new PGlite database with the vector extension.
 * @returns The MikroORM driver and the options that point it at that database.
 */
async function embeddedPostgres() {
  const [{ PgliteDriver }, { PGlite }, { vector }] = await Promise.all([
    import("@mikro-orm/pglite"),
    import("@electric-sql/pglite"),
    import("@electric-sql/pglite-pgvector"),
  ]);
  const pglite = await PGlite.create({ extensions: { vector } });
  await pglite.exec("create extension if not exists vector");
  return { driver: PgliteDriver, options: { dbName: "test", driverOptions: { pglite } } };
}

/**
 * Opens a fresh test database for a database service, with its tables created.
 * @typeParam S - The service.
 * @param service - The declaration from `defineDatabase`.
 * @param options - The entry's kind.
 * @returns The open service; `context` is its database and `close` drops it.
 * @example
 * ```ts
 * import { createTestDatabase } from "@relkit/testing";
 * import { defineDatabase, defineEntity } from "relkit/database";
 *
 * const User = defineEntity("User", (t) => ({ id: t.id(), email: t.string().unique() }));
 * const database = defineDatabase({ entities: { users: User } });
 * const test = await createTestDatabase(database);
 * await test.context.users.insert({ data: { email: "a@example.com" } });
 * await test.close();
 * ```
 */
export async function createTestDatabase<S extends DatabaseService<any, any>>(
  service: S,
  options: TestDatabaseOptions = {},
): Promise<TestDatabase<S>> {
  const active =
    options.kind === "mysql"
      ? await openMysqlTestDatabase(service, options.url)
      : options.kind === "mongo"
        ? await openMongoTestDatabase(service, options.url)
        : options.kind === "postgres"
          ? await activateDatabaseService(service, {
              connection: { entry: "test", adapterId: "postgres" },
              postgresDriver: embeddedPostgres,
            })
          : await openSqlite(service);
  try {
    await active.createSchema();
  } catch (error) {
    await active.close();
    throw error;
  }
  // Only what a test uses: the activation's ORM instance stays inside RelKit.
  return Object.freeze({ dialect: active.dialect, context: active.context, close: active.close });
}

/** In-memory SQLite through the runtime's own driver. */
async function openSqlite<S extends DatabaseService<any, any>>(service: S) {
  const runtime =
    typeof (globalThis as { readonly Bun?: object }).Bun === "undefined" ? "node" : "bun";
  const dialects =
    runtime === "bun"
      ? await import("relkit/runtime/bun/sqlite")
      : await import("relkit/runtime/node/sqlite");
  return activateDatabaseService(service, {
    connection: { entry: "test", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => dialects.sqliteDialect(path),
  });
}
