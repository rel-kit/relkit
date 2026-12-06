/**
 * The lock RelKit holds while migrations run, since MikroORM's migrator takes none. On Postgres,
 * the run opens one transaction, takes `pg_advisory_xact_lock` in it and runs every migration in
 * that transaction: a second run waits on the lock, then reads the migration log after the first
 * one committed and finds nothing pending. The lock ends with the transaction, so a crashed run
 * holds nothing. SQLite runs one instance per database and gets no lock; MySQL and MongoDB add
 * theirs with their packages.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { DatabaseDialect } from "./session.types.js";

/** The advisory lock key of RelKit's migrations: `hashtext('relkit.migrations')` at run time. */
const LOCK = "select pg_advisory_xact_lock(hashtext('relkit.migrations'))";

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
  if (dialect !== "postgres") return run();
  const em = orm.em.fork() as SqlEntityManager;
  return em.transactional(async (inner) => {
    const transaction = inner.getTransactionContext();
    await inner.getConnection().execute(LOCK, [], "all", transaction);
    return run(transaction);
  });
}
