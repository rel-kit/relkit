/**
 * Opens the contract tests' database on the runtime they run on: `bun:sqlite` on Bun and
 * `node:sqlite` on Node. With `RELKIT_CONTRACT_DATABASE` set to `postgres` or `mysql`,
 * `openContract` opens a fresh database on the server of `RELKIT_TEST_POSTGRES_URL` or
 * `RELKIT_TEST_MYSQL_URL` instead, through the driver package's own test harness and driver, loaded
 * by path because `relkit` cannot depend on its drivers (`../contract-postgres/vitest.config.ts`
 * and `../contract-mysql/vitest.config.ts` set it). A contract test states what an application
 * sees and names no symbol of the ORM beneath, so it holds across an upgrade of that ORM; only this
 * harness opens the service.
 */
import { activateDatabaseService } from "../../../src/database/activate-database.js";
import { runDatabaseInvocation } from "../../../src/database/database-invocation.js";
import { openMigrations } from "../../../src/database/migration-runner.js";
import type { Database, DatabaseService } from "../../../src/database/index.js";
import type { Migrations } from "../../../src/database/migrations.types.js";

const onBun = typeof (globalThis as { readonly Bun?: object }).Bun !== "undefined";

async function sqliteDialect(path: string): Promise<object> {
  const module = onBun
    ? await import("../../../src/runtime/bun/sqlite-dialect.js")
    : await import("../../../src/runtime/node/sqlite-dialect.js");
  return module.sqliteDialect(path);
}

/** An open contract database. */
export interface ContractDatabase<S> {
  /** The database outside an invocation: each write commits on its own. */
  readonly database: Database<S>;
  /**
   * Runs a handler as one invocation: its writes commit together, or roll back when it throws.
   * @param handler - Receives the invocation's database.
   * @returns The handler's result.
   */
  readonly invoke: <Value>(handler: (database: Database<S>) => Promise<Value>) => Promise<Value>;
  /** Closes the connection. */
  readonly close: () => Promise<void>;
}

/**
 * Opens a service on a fresh database with its tables: in-memory SQLite, or a new database on the
 * server `RELKIT_CONTRACT_DATABASE` names.
 * @param service - The declaration from `defineDatabase`.
 * @returns The open database; the caller closes it, which drops a server's database.
 */
export async function openContract<S extends DatabaseService<any, any>>(
  service: S,
): Promise<ContractDatabase<S>> {
  const server = serverDatabase();
  const fresh = server === undefined ? undefined : await server.acquire();
  const active = await activateDatabaseService(
    service,
    server === undefined || fresh === undefined
      ? { connection: { entry: "default", adapterId: "sqlite", path: ":memory:" }, sqliteDialect }
      : {
          connection: { entry: "default", adapterId: server.name, url: fresh.url },
          ...(server.name === "postgres"
            ? { postgresDriver: server.driver }
            : { mysqlDriver: server.driver }),
        },
  );
  await active.createSchema();
  return {
    database: active.context,
    invoke: (handler) =>
      runDatabaseInvocation(new Map([["main", active]]) as never, {}, (invocation) =>
        handler(invocation.database("main") as Database<S>),
      ),
    close: async () => {
      await active.close();
      await fresh?.close();
    },
  };
}

/** A server database the contract tests can run on, opened through its driver package. */
interface ServerDatabase {
  readonly name: "postgres" | "mysql";
  /** Creates a fresh database on the configured server; its `close` drops it. */
  readonly acquire: () => Promise<{ readonly url: string; readonly close: () => Promise<void> }>;
  readonly driver: () => Promise<{ readonly driver: object }>;
}

/** @returns The server `RELKIT_CONTRACT_DATABASE` names, or undefined for SQLite. */
function serverDatabase(): ServerDatabase | undefined {
  const name = process.env.RELKIT_CONTRACT_DATABASE;
  if (name === undefined || name === "" || name === "sqlite") return undefined;
  if (name !== "postgres" && name !== "mysql")
    throw new Error(`RELKIT_CONTRACT_DATABASE must be sqlite, postgres or mysql, not ${name}`);
  const root = new URL("../../../../../integrations/packages/", import.meta.url);
  const load = (path: string) => import(new URL(`${name}/${path}`, root).href);
  const acquire = name === "postgres" ? "acquirePostgres" : "acquireMysql";
  return {
    name,
    acquire: async () => {
      const database = await (await load(`tests/${name}-harness.ts`))[acquire]();
      if (database === undefined)
        throw new Error(`Set the URL of the ${name} server for RELKIT_CONTRACT_DATABASE=${name}`);
      return database;
    },
    driver: () => load("src/database/index.ts"),
  };
}

/** The database the contract tests run on: `sqlite`, or the server `RELKIT_CONTRACT_DATABASE` names. */
export function contractDialect(): "sqlite" | "postgres" | "mysql" {
  return serverDatabase()?.name ?? "sqlite";
}

/**
 * Opens the migrations of a service: on a SQLite file, or on a fresh database of the server
 * `RELKIT_CONTRACT_DATABASE` names, which `close` drops.
 * @param service - The declaration. @param folder - Its migration folder. @param path - The SQLite file.
 * @returns The migrations; the caller closes them.
 */
export async function openContractMigrations(
  service: DatabaseService<any, any>,
  folder: string,
  path: string,
): Promise<Migrations> {
  const server = serverDatabase();
  if (server === undefined)
    return openMigrations(service, {
      connection: { entry: "default", adapterId: "sqlite", path },
      sqliteDialect,
      folder,
    });
  const fresh = await server.acquire();
  const migrations = await openMigrations(service, {
    connection: { entry: "default", adapterId: server.name, url: fresh.url },
    ...(server.name === "postgres"
      ? { postgresDriver: server.driver }
      : { mysqlDriver: server.driver }),
    folder,
  });
  return {
    ...migrations,
    close: async () => {
      await migrations.close();
      await fresh.close();
    },
  };
}
