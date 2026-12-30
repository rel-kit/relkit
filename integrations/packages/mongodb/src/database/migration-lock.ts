/**
 * The lock of MongoDB migration runs: a document `{ _id: "relkit.migrations" }` in `relkit_locks`.
 * A run inserts it; a second run's insert fails on the duplicate `_id`, and it waits and tries
 * again, so it reads the migration log after the first run finished. The lock holds an expiry, so a
 * crashed run's lock is taken over after ten minutes.
 */
import type { MikroORM } from "@mikro-orm/core";

/** The lock document's id and collection. */
const LOCK_ID = "relkit.migrations";
const COLLECTION = "relkit_locks";
/** How long a lock holds before another run may take it over. */
const LEASE_MS = 600_000;
/** How often a waiting run tries again. */
const RETRY_MS = 250;

/** The collection methods the lock uses. */
interface LockCollection {
  insertOne(document: object): Promise<unknown>;
  deleteOne(filter: object): Promise<unknown>;
}

/**
 * Whether an error is MongoDB's duplicate-key error.
 * @param error - The failure.
 * @returns True for code 11000.
 */
function duplicate(error: unknown): boolean {
  return (error as { code?: unknown } | undefined)?.code === 11000;
}

/** Ten minutes without a line would look like a run that hangs. */
function warnOfWait(): void {
  process.emitWarning(
    "Another migration run holds the lock, so this one waits for it. If that run crashed, its lock ends ten minutes after it started.",
    { type: "RelkitWarning", code: "RELKIT_DB_MIGRATION_LOCKED" },
  );
}

/**
 * Runs migration work while holding the lock.
 * @typeParam Value - The work's result.
 * @param orm - The service's MikroORM instance.
 * @param run - The work.
 * @returns Its result, after the lock is released.
 */
export async function withMongoLock<Value>(
  orm: MikroORM,
  run: () => Promise<Value>,
): Promise<Value> {
  const connection = orm.em.getConnection() as unknown as {
    getDb(): { collection(name: string): LockCollection };
  };
  const locks = connection.getDb().collection(COLLECTION);
  let waiting = false;
  for (;;) {
    // A lock whose run crashed has expired; removing it lets this run take it.
    await locks.deleteOne({ _id: LOCK_ID, expiresAt: { $lt: new Date() } });
    try {
      await locks.insertOne({ _id: LOCK_ID, expiresAt: new Date(Date.now() + LEASE_MS) });
      break;
    } catch (error) {
      if (!duplicate(error)) throw error;
      if (!waiting) warnOfWait();
      waiting = true;
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
    }
  }
  try {
    return await run();
  } finally {
    await locks.deleteOne({ _id: LOCK_ID });
  }
}
