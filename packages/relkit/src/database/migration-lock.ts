/**
 * The lock RelKit holds while migrations run, since MikroORM's migrator takes none. On Postgres,
 * the run opens one transaction, takes `pg_advisory_xact_lock` in it and runs every migration in
 * that transaction: a second run waits on the lock, then reads the migration log after the first
 * one committed and finds nothing pending. The lock ends with the transaction, so a crashed run
 * holds nothing. On MySQL, where a schema statement commits at once, the run holds the session lock
 * `get_lock('relkit.migrations')` on the connection of its transaction and releases it after the
 * last migration; a crashed run's lock ends with its connection. SQLite runs one instance per
 * database and gets no lock.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { DatabaseDialect } from "./session.types.js";

/** The advisory lock key of RelKit's migrations: `hashtext('relkit.migrations')` at run time. */
const LOCK = "select pg_advisory_xact_lock(hashtext('relkit.migrations'))";
/** MySQL's named lock, waited for up to ten minutes. */
const MYSQL_LOCK = "select get_lock('relkit.migrations', 600) as locked";
const MYSQL_UNLOCK = "select release_lock('relkit.migrations')";

/**
 * Runs migration work under the lock of the dialect.
 * @typeParam Value - The work's result.
 * @param orm - The service's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @param run - The work; on Postgres it receives the transaction to run the migrations in.
 * @returns The work's result, after the commit.
 */
export async function withMigrationLock<Value>(
  orm: MikroORM,
  dialect: DatabaseDialect,
  run: (transaction?: unknown) => Promise<Value>,
): Promise<Value> {
  if (dialect !== "postgres" && dialect !== "mysql") return run();
  const em = orm.em.fork() as SqlEntityManager;
  return em.transactional(async (inner) => {
    const transaction = inner.getTransactionContext();
    const connection = inner.getConnection();
    if (dialect === "postgres") {
      await connection.execute(LOCK, [], "all", transaction);
      return run(transaction);
    }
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
