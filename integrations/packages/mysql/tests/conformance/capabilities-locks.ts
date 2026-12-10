/**
 * The lock and connection codes of the MySQL capability conformance (`capabilities-conformance.ts`):
 * two transactions that lock the same two rows in opposite order meet a deadlock, and MySQL rolls
 * one back, which reaches the caller as `RELKIT_DB_LOCK_CONFLICT`; a statement that waits past
 * `innodb_lock_wait_timeout` is the same code; a server that does not answer is
 * `RELKIT_DB_CONNECTION_FAILED`.
 * Each is a `DatabaseError` whose cause is a plain `Error`, never a class of the ORM beneath.
 */
import { strict as assert } from "node:assert";
import { DatabaseError, defineDatabase, defineEntity, sql } from "relkit/database";
import { activateDatabaseService } from "relkit/database/server";

const Counter = defineEntity("LockCounter", (t) => ({ id: t.id(), value: t.integer() }));
const counters = defineDatabase({ entities: { counters: Counter } });

/** The connection and driver of one entry, as `activateDatabaseService` takes them. */
interface Entry {
  readonly connection: { readonly entry: string; readonly adapterId: string; readonly url: string };
  readonly mysqlDriver: () => Promise<object>;
}

/**
 * Checks a deadlock and a lock wait timeout.
 * @param entry - A fresh database of the server.
 */
export async function assertLockConflict(entry: Entry): Promise<void> {
  const active = await activateDatabaseService(counters, entry as never);
  try {
    await active.createSchema();
    const db = active.context;
    const first = await db.counters.insert({ data: { value: 0 } });
    const second = await db.counters.insert({ data: { value: 0 } });
    const locked = barrier(2);
    const crossed = (from: number, to: number) =>
      db.transaction(async (tx) => {
        await tx.counters.update({ where: { id: from }, data: { value: 1 } });
        await locked();
        await tx.counters.update({ where: { id: to }, data: { value: 2 } });
      });
    const results = await Promise.allSettled([
      crossed(first.id, second.id),
      crossed(second.id, first.id),
    ]);
    const failures = results.flatMap((result) =>
      result.status === "rejected" ? [result.reason as unknown] : [],
    );
    assert.equal(failures.length, 1, "MySQL rolls back one transaction of the deadlock");
    assertCode(failures[0], "RELKIT_DB_LOCK_CONFLICT");
    const held = barrier(2);
    const holder = db.transaction(async (tx) => {
      await tx.counters.update({ where: { id: first.id }, data: { value: 3 } });
      await held();
      await new Promise((resolve) => setTimeout(resolve, 2500));
    });
    const waiter = db.transaction(async (tx) => {
      await tx.query(sql`set session innodb_lock_wait_timeout = 1`);
      await held();
      await tx.counters.update({ where: { id: first.id }, data: { value: 4 } });
    });
    const [kept, timedOut] = await Promise.allSettled([holder, waiter]);
    assert.equal(kept.status, "fulfilled");
    assert.equal(timedOut.status, "rejected");
    assertCode(timedOut.reason, "RELKIT_DB_LOCK_CONFLICT");
  } finally {
    await active.close();
  }
}

/**
 * Checks a server that refuses the connection.
 * @param entry - The entry; its URL is pointed at a closed port.
 */
export async function assertConnectionFailed(entry: Entry): Promise<void> {
  const url = new URL(entry.connection.url);
  url.port = "1";
  const failure = await activateDatabaseService(counters, {
    ...entry,
    connection: { ...entry.connection, url: url.href },
  } as never).then(
    async (active) => {
      try {
        return await active.context.counters.count().then(
          () => new Error("the read did not fail"),
          (thrown: unknown) => thrown,
        );
      } finally {
        await active.close().catch(() => undefined);
      }
    },
    (thrown: unknown) => thrown,
  );
  assertCode(failure, "RELKIT_DB_CONNECTION_FAILED");
}

/**
 * A promise each of `count` callers awaits, settled once all have arrived.
 * @param count - The callers.
 * @returns The arrival.
 */
function barrier(count: number): () => Promise<void> {
  let arrived = 0;
  let open!: () => void;
  const all = new Promise<void>((resolve) => (open = resolve));
  return () => {
    arrived += 1;
    if (arrived === count) open();
    return all;
  };
}

/**
 * Checks a failure's code and that its cause is a plain error.
 * @param error - The failure. @param code - The code it must carry.
 */
function assertCode(error: unknown, code: string): void {
  assert.ok(error instanceof DatabaseError, String(error));
  assert.equal(error.code, code, `${error.message} (${String(error.cause?.message)})`);
  if (error.cause !== undefined) assert.equal(Object.getPrototypeOf(error.cause), Error.prototype);
}
