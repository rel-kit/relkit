/**
 * The MongoDB test database of `createTestDatabase`: a fresh database with a unique `relkit_test_…`
 * name on the replica set of `MONGO_URL` (the `compose.yaml` service in development, a `docker run
 * … --replSet` step in CI), dropped when the test closes it. The developer's own database is never
 * written, and two runs at once get two databases. The driver comes from the application's
 * `@relkit/mongodb`.
 */
import type { DatabaseService } from "relkit/database";
import { activateDatabaseService, type DatabaseActivation } from "relkit/database/server";
import { driverUnavailable, TestDatabaseUnavailableError } from "./test-database-errors.js";

/** How long a test waits for the server before it reports it unreachable, in milliseconds. */
const SELECTION_TIMEOUT_MS = 5_000;

/**
 * Opens a service on a fresh MongoDB database and creates its indexes.
 * @typeParam S - The service.
 * @param service - The declaration from `defineDatabase`.
 * @param serverUrl - The server; `MONGO_URL` when left out.
 * @returns The open service; `close` closes it and drops the database.
 * @throws TestDatabaseUnavailableError when no URL is set or the server cannot be reached.
 */
export async function openMongoTestDatabase<S extends DatabaseService<any, any>>(
  service: S,
  serverUrl = process.env["MONGO_URL"],
): Promise<DatabaseActivation<S>> {
  const fail = (reason: string) =>
    new TestDatabaseUnavailableError(reason, "MONGO_URL", "a MongoDB replica set");
  if (serverUrl === undefined || serverUrl === "") throw fail("MONGO_URL is not set");
  const mongoDriver = async () => {
    try {
      return (await import("@relkit/mongodb/database")) as { driver: object };
    } catch (cause) {
      throw driverUnavailable("@relkit/mongodb", cause);
    }
  };
  const url = new URL(serverUrl);
  url.pathname = `/relkit_test_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
  if (!url.searchParams.has("serverSelectionTimeoutMS"))
    url.searchParams.set("serverSelectionTimeoutMS", String(SELECTION_TIMEOUT_MS));
  const active = await activateDatabaseService(service, {
    connection: { entry: "test", adapterId: "mongo", url: url.toString() },
    mongoDriver,
  }).catch((cause: unknown) => {
    if (cause instanceof TestDatabaseUnavailableError) throw cause;
    // A standalone server is reachable: its own coded refusal says what to change.
    if ((cause as { code?: string }).code === "RELKIT_DB_TRANSACTIONS_REQUIRED") throw cause;
    throw fail(`MongoDB at MONGO_URL cannot be reached (${String(cause).slice(0, 120)})`);
  });
  let closing: Promise<void> | undefined;
  const connection = active.orm.em.getConnection() as unknown as {
    getDb(): { dropDatabase(): Promise<unknown> };
  };
  return Object.freeze({
    ...active,
    close: () =>
      (closing ??= (async () => {
        try {
          await connection.getDb().dropDatabase();
        } finally {
          await active.close();
        }
      })()),
  });
}
