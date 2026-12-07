/**
 * The lock RelKit holds while migrations run, since MikroORM's migrator takes none. On Postgres,
 * the run pins one pooled connection and holds the session lock `pg_advisory_lock` on it, outside
 * any transaction, while the migrations run on other connections: each in its own transaction, or
 * outside one when it is non-transactional, such as a concurrent vector index build. A second run
 * waits on the lock, then reads the migration log after the first one finished and finds nothing
 * pending. A crashed run's lock ends with its connection. On MySQL, where a schema statement commits at once, the run holds the session lock
 * `get_lock('relkit.migrations')` on the connection of its transaction and releases it after the
 * last migration; a crashed run's lock ends with its connection. SQLite runs one instance per
 * database and gets no lock.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { CompiledQuery, type Kysely } from "kysely";
import type { DatabaseDialect } from "./session.types.js";

/** The session advisory lock of RelKit's migrations: `hashtext('relkit.migrations')` at run time. */
const LOCK = "select pg_advisory_lock(hashtext('relkit.migrations'))";
const UNLOCK = "select pg_advisory_unlock(hashtext('relkit.migrations'))";
/** MySQL's named lock, waited for up to ten minutes. */
const MYSQL_LOCK = "select get_lock('relkit.migrations', 600) as locked";
const MYSQL_UNLOCK = "select release_lock('relkit.migrations')";

/**
 * Runs migration work under the lock of the dialect.
 * @typeParam Value - The work's result.
 * @param orm - The service's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @param run - The work; on MySQL it receives the transaction to run the migrations in.
 * @returns The work's result, after the lock is released.
 */
export async function withMigrationLock<Value>(
  orm: MikroORM,
  dialect: DatabaseDialect,
  run: (transaction?: unknown) => Promise<Value>,
): Promise<Value> {
  if (dialect === "postgres") return withSessionLock(orm, () => run());
  if (dialect !== "mysql") return run();
  const em = orm.em.fork() as SqlEntityManager;
  return em.transactional(async (inner) => {
    const transaction = inner.getTransactionContext();
    const connection = inner.getConnection();
    const [row] = (await connection.execute(MYSQL_LOCK, [], "all", transaction)) as {
      locked: number | null;
    }[];
    if (row?.locked !== 1) throw new Error("Another run holds the migration lock of this database");
    try {
      return await run(transaction);
    } finally {
      await connection.execute(MYSQL_UNLOCK, [], "all", transaction);
    }
  });
}

/**
 * Holds Postgres's session advisory lock on one pinned connection while the work runs on others.
 * @param orm - The service's MikroORM instance.
 * @param run - The work.
 * @returns The work's result, after the unlock.
 */
async function withSessionLock<Value>(orm: MikroORM, run: () => Promise<Value>): Promise<Value> {
  const client = (orm.em.getConnection() as unknown as { getClient(): Kysely<never> }).getClient();
  return client.connection().execute(async (pinned) => {
    await pinned.executeQuery(CompiledQuery.raw(LOCK));
    try {
      return await run();
    } finally {
      await pinned.executeQuery(CompiledQuery.raw(UNLOCK));
    }
  });
}
