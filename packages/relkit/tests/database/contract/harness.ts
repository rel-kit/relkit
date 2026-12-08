/**
 * Opens the contract tests' database on the runtime they run on: `bun:sqlite` on Bun and
 * `node:sqlite` on Node. A contract test states what an application sees and names no symbol of the
 * ORM beneath, so it holds across an upgrade of that ORM; only this harness opens the service.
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
 * Opens a service on a fresh in-memory SQLite database with its tables.
 * @param service - The declaration from `defineDatabase`.
 * @returns The open database; the caller closes it.
 */
export async function openContract<S extends DatabaseService<any, any>>(
  service: S,
): Promise<ContractDatabase<S>> {
  const active = await activateDatabaseService(service, {
    connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect,
  });
  await active.createSchema();
  return {
    database: active.context,
    invoke: (handler) =>
      runDatabaseInvocation(new Map([["main", active]]) as never, {}, (invocation) =>
        handler(invocation.database("main") as Database<S>),
      ),
    close: () => active.close(),
  };
}

/**
 * Opens the migrations of a service on a SQLite file.
 * @param service - The declaration. @param folder - Its migration folder. @param path - The file.
 * @returns The migrations; the caller closes them.
 */
export function openContractMigrations(
  service: DatabaseService<any, any>,
  folder: string,
  path: string,
): Promise<Migrations> {
  return openMigrations(service, {
    connection: { entry: "default", adapterId: "sqlite", path },
    sqliteDialect,
    folder,
  });
}
