/**
 * Replication positions for read-your-writes across requests (Labs). After a write commits, the
 * primary's position is read: Postgres the WAL LSN, MySQL the executed GTID set, MongoDB the
 * cluster's operation time. A later read checks whether a replica has replayed past that position,
 * waiting at most the entry's bounded wait: Postgres compares `pg_last_wal_replay_lsn()`, MySQL runs
 * `WAIT_FOR_EXECUTED_GTID_SET`, and MongoDB compares the secondary's applied optime from `hello`. Every position is read from the server, never trusted from the token's text alone:
 * a malformed token position is treated as "not caught up", so the read goes to the primary.
 * @experimental Labs: read replicas can change in any release.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { DatabaseDialect } from "./session.types.js";

/** How often a Postgres replica is polled while a read waits for it, in milliseconds. */
const POLL_MS = 10;

/** One row of a raw statement. */
type Row = Readonly<Record<string, unknown>>;

/**
 * Runs one statement on an ORM's own connection, outside any transaction.
 * @param orm - The primary's or a replica's MikroORM instance.
 * @param text - The statement.
 * @param parameters - Bound values.
 * @returns The rows.
 */
async function rows(orm: MikroORM, text: string, parameters: readonly unknown[]): Promise<Row[]> {
  const connection = orm.em.getConnection() as unknown as {
    execute(text: string, parameters: readonly unknown[], mode: "all"): Promise<Row[]>;
  };
  return connection.execute(text, parameters, "all");
}

/** The MongoDB database handle the positions use. */
interface MongoDb {
  command(command: object, options?: { readonly readPreference?: string }): Promise<Row>;
}

/**
 * The MongoDB database of an ORM instance.
 * @param orm - A MikroORM instance on a `mongo()` entry.
 * @returns Its driver database.
 */
function mongoDb(orm: MikroORM): MongoDb {
  return (orm.em.getConnection() as unknown as { getDb(): MongoDb }).getDb();
}

/**
 * Reads the primary's position after a commit.
 * @param orm - The primary's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @returns The position as text: an LSN, a GTID set, or `<seconds>.<increment>` of a cluster time.
 */
export async function primaryPosition(
  orm: MikroORM,
  dialect: DatabaseDialect,
): Promise<string | undefined> {
  if (dialect === "postgres")
    return String((await rows(orm, "select pg_current_wal_lsn()::text as p", []))[0]?.p);
  if (dialect === "mysql")
    return String((await rows(orm, "select @@global.gtid_executed as p", []))[0]?.p).replace(
      /\s+/g,
      "",
    );
  if (dialect === "mongo") {
    const reply = await mongoDb(orm).command({ ping: 1 });
    const time = reply.operationTime as { high?: number; low?: number } | undefined;
    return time?.high === undefined ? undefined : `${time.high}.${time.low}`;
  }
  return undefined;
}

/**
 * Whether a replica has replayed past a position, waiting at most `waitMs`.
 * @param orm - The replica's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @param position - The token's position for the entry.
 * @param waitMs - The bounded wait; 0 checks once.
 * @returns True when the replica has the write.
 */
export async function replicaHasPosition(
  orm: MikroORM,
  dialect: DatabaseDialect,
  position: string,
  waitMs: number,
): Promise<boolean> {
  try {
    if (dialect === "postgres") return await postgresCaughtUp(orm, position, waitMs);
    if (dialect === "mysql") return await mysqlCaughtUp(orm, position, waitMs);
    if (dialect === "mongo") return await mongoCaughtUp(orm, position, waitMs);
  } catch {
    // A malformed position, or a replica that cannot answer, sends the read to the primary.
    return false;
  }
  return false;
}

/**
 * Polls `pg_last_wal_replay_lsn()` until it reaches the LSN or the wait ends.
 * @param orm - The replica.
 * @param lsn - The token's LSN.
 * @param waitMs - The bounded wait.
 * @returns Whether it caught up.
 */
async function postgresCaughtUp(orm: MikroORM, lsn: string, waitMs: number): Promise<boolean> {
  if (!/^[0-9A-Fa-f]{1,8}\/[0-9A-Fa-f]{1,8}$/.test(lsn)) return false;
  const deadline = Date.now() + waitMs;
  for (;;) {
    const [row] = await rows(
      orm,
      "select coalesce(pg_last_wal_replay_lsn() >= ?::pg_lsn, false) as ok",
      [lsn],
    );
    if (row?.ok === true) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

/**
 * Checks, or waits for, the GTID set on a MySQL replica.
 * @param orm - The replica.
 * @param gtids - The token's GTID set.
 * @param waitMs - The bounded wait.
 * @returns Whether it caught up.
 */
async function mysqlCaughtUp(orm: MikroORM, gtids: string, waitMs: number): Promise<boolean> {
  // An empty set carries no position, as on a primary without GTIDs: read from the primary.
  if (gtids === "") return false;
  if (!/^[0-9A-Fa-f:,\-]+$/.test(gtids)) return false;
  if (waitMs <= 0) {
    const [row] = await rows(orm, "select gtid_subset(?, @@global.gtid_executed) as ok", [gtids]);
    return Number(row?.ok) === 1;
  }
  // 0 when the set was executed within the timeout, 1 when the timeout passed.
  const [row] = await rows(orm, "select wait_for_executed_gtid_set(?, ?) as timedout", [
    gtids,
    waitMs / 1000,
  ]);
  return Number(row?.timedout) === 0;
}

/**
 * Polls the secondary's applied optime, `lastWrite.opTime.ts` of `hello`, until it reaches the
 * cluster time or the wait ends. `hello` needs no role, and the optime it reports is the one the
 * secondary has applied, so its reads see every write up to it.
 * @param orm - The replica: a `mongo()` URL with `directConnection=true` to one secondary.
 * @param time - The token's cluster time, `<seconds>.<increment>`.
 * @param waitMs - The bounded wait; 0 checks once.
 * @returns Whether the secondary has the write.
 */
async function mongoCaughtUp(orm: MikroORM, time: string, waitMs: number): Promise<boolean> {
  const match = /^(\d{1,10})\.(\d{1,10})$/.exec(time);
  if (match === null) return false;
  const want = [Number(match[1]), Number(match[2])] as const;
  const db = mongoDb(orm);
  const deadline = Date.now() + waitMs;
  for (;;) {
    const reply = await db.command({ hello: 1 });
    const applied = (reply.lastWrite as { opTime?: { ts?: { high?: number; low?: number } } })
      ?.opTime?.ts;
    const high = applied?.high ?? 0;
    const low = applied?.low ?? 0;
    if (high > want[0] || (high === want[0] && low >= want[1])) return true;
    if (Date.now() >= deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
