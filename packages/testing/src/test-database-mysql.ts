/**
 * The MySQL test database of `createTestDatabase`: a fresh database with a unique `relkit_test_…`
 * name on the MySQL server of `MYSQL_URL` (the `compose.yaml` service in development, a service
 * container in CI), dropped when the test closes it. The developer's own database is never written,
 * and two runs at once get two databases. The driver comes from the application's `@relkit/mysql`.
 */
import type { DatabaseService } from "relkit/database";
import { activateDatabaseService, type DatabaseActivation } from "relkit/database/server";

/** Fails when no test database server can be reached, naming the variable and the two commands. */
export class TestDatabaseUnavailableError extends Error {
  readonly code = "RELKIT_TEST_DATABASE_UNAVAILABLE";
  /**
   * Creates the failure.
   * @param reason - What is missing.
   * @param variable - The variable that names the server: `MYSQL_URL` or `MONGO_URL`.
   * @param server - The server it names.
   */
  constructor(reason: string, variable = "MYSQL_URL", server = "a MySQL server") {
    super(
      `RELKIT_TEST_DATABASE_UNAVAILABLE: ${reason}. Set ${variable} to ${server}, or start the development one with \`relkit docker\` and \`docker compose up -d --wait\`.`,
    );
    this.name = "TestDatabaseUnavailableError";
  }
}

/**
 * Opens a service on a fresh MySQL database and creates its tables.
 * @typeParam S - The service.
 * @param service - The declaration from `defineDatabase`.
 * @param serverUrl - The server; `MYSQL_URL` when left out.
 * @returns The open service; `close` closes it and drops the database.
 * @throws TestDatabaseUnavailableError when no URL is set or the server cannot be reached.
 */
export async function openMysqlTestDatabase<S extends DatabaseService<any, any>>(
  service: S,
  serverUrl = process.env["MYSQL_URL"],
): Promise<DatabaseActivation<S>> {
  if (serverUrl === undefined || serverUrl === "")
    throw new TestDatabaseUnavailableError("MYSQL_URL is not set");
  const mysqlDriver = async () => {
    try {
      return (await import("@relkit/mysql/database")) as { driver: object };
    } catch {
      throw new TestDatabaseUnavailableError("@relkit/mysql is not installed");
    }
  };
  // The service opened on the server's own database only creates and drops the test database.
  const unreachable = (cause: unknown): never => {
    if (cause instanceof TestDatabaseUnavailableError) throw cause;
    throw new TestDatabaseUnavailableError(
      `MySQL at MYSQL_URL cannot be reached (${String(cause).slice(0, 120)})`,
    );
  };
  const admin = await activateDatabaseService(service, {
    connection: { entry: "test", adapterId: "mysql", url: serverUrl },
    mysqlDriver,
  }).catch(unreachable);
  const name = `relkit_test_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const execute = (statement: string) => admin.orm.em.getConnection().execute(statement);
  try {
    await execute(`create database \`${name}\``);
  } catch (cause) {
    await admin.close();
    unreachable(cause);
  }
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  let active: DatabaseActivation<S>;
  try {
    active = await activateDatabaseService(service, {
      connection: { entry: "test", adapterId: "mysql", url: url.toString() },
      mysqlDriver,
    });
  } catch (error) {
    await execute(`drop database if exists \`${name}\``);
    await admin.close();
    throw error;
  }
  let closing: Promise<void> | undefined;
  return Object.freeze({
    ...active,
    close: () =>
      (closing ??= (async () => {
        try {
          await active.close();
          await execute(`drop database if exists \`${name}\``);
        } finally {
          await admin.close();
        }
      })()),
  });
}
