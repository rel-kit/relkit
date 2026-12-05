/**
 * `createTestDatabase`: opens a database service of `relkit/database` on an in-memory SQLite
 * database with every table of its entities, for one test. The SQLite dialect comes from the
 * runtime the test runs on, `bun:sqlite` on Bun and `node:sqlite` on Node, so nothing is installed
 * and no service runs. The caller closes it, which drops the database.
 */
import type { DatabaseService } from "relkit/database";
import { activateDatabaseService, type DatabaseActivation } from "relkit/database/server";

/**
 * Opens a fresh in-memory SQLite database for a database service, with its tables created.
 * @typeParam S - The service.
 * @param service - The declaration from `defineDatabase`.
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
): Promise<DatabaseActivation<S>> {
  const runtime =
    typeof (globalThis as { readonly Bun?: object }).Bun === "undefined" ? "node" : "bun";
  const dialects =
    runtime === "bun"
      ? await import("relkit/runtime/bun/sqlite")
      : await import("relkit/runtime/node/sqlite");
  const active = await activateDatabaseService(service, {
    connection: { entry: "test", adapterId: "sqlite", path: ":memory:" },
    sqliteDialect: (path) => dialects.sqliteDialect(path),
  });
  try {
    await active.createSchema();
  } catch (error) {
    await active.close();
    throw error;
  }
  return active;
}
