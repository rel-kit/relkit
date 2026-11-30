/**
 * Sweep of the per-run databases the Vercel and Cloudflare newcomer tests create on their Postgres
 * server. A run drops its database in a `finally` block, which never runs when the runner is
 * cancelled. Postgres records no creation time, so `databaseAdmin` stamps each database with a
 * comment at creation, and the sweep drops the `relkit_test_*` databases whose stamp is older than
 * a day. A database without a readable stamp is kept and named in the log, never guessed at.
 */
import { SQL } from "bun";
import { LEFTOVER_AGE_MS } from "../railway-newcomer/sweep.js";

/** Prefix of every database the newcomer tests create (`relkit-test-<id>` with underscores). */
export const TEST_DATABASE_PREFIX = "relkit_test_";

const STAMP = "relkit-test created ";

/**
 * The comment a test database carries.
 * @param created - Creation time.
 * @returns The comment text.
 */
export function databaseStamp(created: Date): string {
  return `${STAMP}${created.toISOString()}`;
}

/** A test database as the sweep sees it. */
export interface TestDatabase {
  readonly name: string;
  /** The database's comment, if any. */
  readonly comment: string | null;
}

/** The Postgres operations the sweep needs. */
export interface DatabaseSweepClient {
  /** @returns Every database whose name starts with {@link TEST_DATABASE_PREFIX}. */
  databases(): Promise<readonly TestDatabase[]>;
  /** @param name - Database to drop. */
  drop(name: string): Promise<void>;
}

/**
 * Drops the test databases stamped more than a day ago.
 * @param client - Postgres operations.
 * @param now - Current time in milliseconds.
 * @param log - Progress output.
 * @returns The names dropped and the names kept.
 */
export async function sweepTestDatabases(
  client: DatabaseSweepClient,
  now: number,
  log: (message: string) => void = () => undefined,
): Promise<{ readonly dropped: readonly string[]; readonly kept: readonly string[] }> {
  const dropped: string[] = [];
  const kept: string[] = [];
  for (const database of await client.databases()) {
    if (!database.name.startsWith(TEST_DATABASE_PREFIX)) continue;
    const created = database.comment?.startsWith(STAMP)
      ? Date.parse(database.comment.slice(STAMP.length))
      : Number.NaN;
    if (Number.isFinite(created) && now - created > LEFTOVER_AGE_MS) {
      await client.drop(database.name);
      log(`Dropped database ${database.name}, ${database.comment}`);
      dropped.push(database.name);
    } else {
      if (!Number.isFinite(created))
        log(`Kept database ${database.name}: it has no creation stamp`);
      kept.push(database.name);
    }
  }
  log(`Swept the test databases: ${dropped.length} dropped, ${kept.length} kept`);
  return { dropped, kept };
}

/**
 * Creates the client over a role that may create and drop databases.
 * @param adminUrl - URL of that role.
 * @returns The live client.
 */
export function postgresSweepClient(adminUrl: string): DatabaseSweepClient {
  const query = async <T>(run: (sql: SQL) => Promise<T>): Promise<T> => {
    const sql = new SQL(adminUrl, { max: 1 });
    try {
      return await run(sql);
    } finally {
      await sql.close();
    }
  };
  return {
    databases: () =>
      query(
        (sql) => sql`
          select datname as name, shobj_description(oid, 'pg_database') as comment
          from pg_database where starts_with(datname, ${TEST_DATABASE_PREFIX})`,
      ),
    drop: (name) =>
      query(async (sql) => {
        await sql.unsafe(`drop database if exists "${name.replaceAll('"', '""')}" with (force)`);
      }),
  };
}
