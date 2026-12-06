/**
 * Supplies a real MongoDB database to the tests. With `RELKIT_TEST_MONGO_URL` (a single-node
 * replica set: CI's `docker run … --replSet` step, or a local `mongo:8.0` container) each suite gets
 * a fresh, uniquely named database on that server, dropped by `close()`; without it the suites skip.
 * `RELKIT_TEST_MONGO_STANDALONE_URL` names a standalone server for the refusal test, and
 * `RELKIT_TEST_MONGO_SEARCH_URL` a server with `mongot` (`mongodb-atlas-local`) for vector search.
 * It talks to MongoDB through the `mongodb` driver MikroORM uses, so one harness serves Bun and Node.
 */
import { randomUUID } from "node:crypto";
import { MongoClient, type Db } from "mongodb";

/** One acquired test database. */
export interface TestMongo {
  readonly url: string;
  readonly db: Db;
  readonly close: () => Promise<void>;
}

/** True when a replica set is configured for this run. */
export const mongoAvailable = process.env.RELKIT_TEST_MONGO_URL !== undefined;

/**
 * Creates a uniquely named database on a configured server.
 * @param serverUrl - The server; the replica set of `RELKIT_TEST_MONGO_URL` by default.
 * @returns The database, or undefined when no server is configured.
 */
export async function acquireMongo(
  serverUrl = process.env.RELKIT_TEST_MONGO_URL,
): Promise<TestMongo | undefined> {
  if (serverUrl === undefined) return undefined;
  const name = `relkit_test_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const client = await MongoClient.connect(url.toString());
  const db = client.db(name);
  return {
    url: url.toString(),
    db,
    close: async () => {
      await db.dropDatabase().catch(() => undefined);
      await client.close();
    },
  };
}
