/**
 * Supplies a real MySQL database to the tests. With `RELKIT_TEST_MYSQL_URL` (CI's service
 * container, or a local `mysql:8.4` container) each suite gets a fresh, uniquely named database on
 * that server, dropped by `close()`; without it the suites skip. It talks to MySQL through
 * `mysql2`, the client MikroORM's MySQL driver uses, so one harness serves Bun and Node.
 */
import { randomUUID } from "node:crypto";
import { createConnection, type Connection, type RowDataPacket } from "mysql2/promise";

/** One acquired test database. */
export interface TestMysql {
  readonly url: string;
  readonly query: (text: string) => Promise<readonly Record<string, unknown>[]>;
  readonly close: () => Promise<void>;
}

/** True when a MySQL server is configured for this run. */
export const mysqlAvailable = process.env.RELKIT_TEST_MYSQL_URL !== undefined;

/**
 * Creates a uniquely named database on the configured server.
 * @returns The database, or undefined when no server is configured.
 */
export async function acquireMysql(): Promise<TestMysql | undefined> {
  const serverUrl = process.env.RELKIT_TEST_MYSQL_URL;
  if (serverUrl === undefined) return undefined;
  const name = `relkit_test_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const admin = await createConnection(serverUrl);
  await admin.query(`create database \`${name}\``);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const client = await createConnection(url.toString());
  return {
    url: url.toString(),
    query: (text) => rows(client, text),
    close: async () => {
      await client.end();
      await admin.query(`drop database if exists \`${name}\``);
      await admin.end();
    },
  };
}

/**
 * Runs one unprepared statement.
 * @param client - An open connection.
 * @param text - The statement.
 * @returns Its rows; an empty list for a statement without rows.
 */
async function rows(client: Connection, text: string): Promise<readonly Record<string, unknown>[]> {
  const [result] = await client.query<RowDataPacket[]>(text);
  return Array.isArray(result) ? result : [];
}
