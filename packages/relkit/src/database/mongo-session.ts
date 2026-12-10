/**
 * The sessions of a service on a `mongo()` entry (design decision 21). MongoDB has no savepoints:
 * a failed write aborts the whole transaction. The invocation session opens its transaction on the
 * first write, like the SQL one, but runs each write on it directly; once a write, or an explicit
 * `transaction` callback that wrote, fails, the session is aborted: later writes fail at once and
 * `commit` rolls back and fails the invocation with `RELKIT_DB_TRANSACTION_ABORTED`, even when the
 * handler caught the error. A nested call joins its caller's session with no savepoint of its own,
 * so a failed nested call that wrote fails its caller too. Outside an invocation each write commits
 * on its own, and a nested `transaction` joins the open one, since MikroORM's nested
 * `transactional` fails on MongoDB.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { DatabaseError } from "./database-errors.js";
import { driverCause } from "./database-failure.js";
import type { SessionPort } from "./session.types.js";
import type { InvocationSession } from "./invocation-session.types.js";
import type { DatabaseTelemetry } from "./database-telemetry.types.js";
import { startTransactionSpan, type TransactionSpan } from "./transaction-span.js";

/** An entity manager of the MongoDB driver, typed as the port's. */
type Manager = SqlEntityManager;

/** The state an invocation session and its nested calls share. */
interface MongoState {
  readonly orm: MikroORM;
  /** The transaction's entity manager, once the first write opened it. */
  em?: Manager;
  /** The tail of the work queue. */
  queue: Promise<void>;
  /** Whether any write ran. */
  wrote: boolean;
  /** The failure that aborted the transaction. */
  aborted?: unknown;
  readonly telemetry?: DatabaseTelemetry;
  span?: TransactionSpan | undefined;
}

/**
 * The error of an aborted transaction.
 * @param cause - The failure that aborted it.
 * @returns The coded error.
 */
function abortedError(cause: unknown): DatabaseError {
  return new DatabaseError({
    code: "RELKIT_DB_TRANSACTION_ABORTED",
    message:
      "RELKIT_DB_TRANSACTION_ABORTED: a failed write aborted the invocation's MongoDB transaction, which has no savepoints; none of its writes were kept",
    cause: cause instanceof Error ? cause : new Error(String(cause)),
  });
}

/**
 * Runs work after everything queued before it.
 * @param state - The shared state.
 * @param work - The work.
 * @returns Its result.
 */
function queued<Value>(state: MongoState, work: () => Promise<Value>): Promise<Value> {
  const result = state.queue.then(work, work);
  state.queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/**
 * Runs a write on the invocation's transaction, opening it first; a failure aborts the session.
 * @param state - The shared state.
 * @param run - The write.
 * @returns Its result.
 */
function written<Value>(state: MongoState, run: (em: Manager) => Promise<Value>): Promise<Value> {
  return queued(state, async () => {
    if (state.aborted !== undefined) throw abortedError(state.aborted);
    state.wrote = true;
    if (state.em === undefined) {
      const em = state.orm.em.fork() as Manager;
      await em.begin();
      state.em = em;
      state.span = startTransactionSpan(state.telemetry);
    }
    try {
      return await run(state.em);
    } catch (error) {
      state.aborted = error;
      throw error;
    }
  });
}

/**
 * The port of an invocation session or a nested call on it.
 * @param state - The shared state.
 * @param onWrite - Records a write of a nested call.
 * @returns The port.
 */
function port(state: MongoState, onWrite: () => void = () => {}): SessionPort {
  const fork = () => (state.em ?? state.orm.em.fork()) as Manager;
  return Object.freeze({
    dialect: "mongo",
    read: (run) => (state.em === undefined ? run(fork()) : queued(state, () => run(state.em!))),
    write: (run) => {
      onWrite();
      return written(state, run);
    },
    clear: () => state.em?.clear(),
    entityManager: fork,
    // An explicit transaction joins the invocation's: without a savepoint its failure aborts it.
    transaction: (run) => {
      onWrite();
      return written(state, (em) => run(transactionSession(em)));
    },
  } satisfies SessionPort);
}

/**
 * Opens the session of one invocation on a MongoDB service; nothing runs until a query.
 * @param orm - The activation's MikroORM instance.
 * @param telemetry - The service's telemetry, for the transaction span.
 * @returns The session.
 */
export function openMongoInvocationSession(
  orm: MikroORM,
  telemetry?: DatabaseTelemetry,
): InvocationSession {
  const state: MongoState = {
    orm,
    ...(telemetry === undefined ? {} : { telemetry }),
    queue: Promise.resolve(),
    wrote: false,
  };
  let ended = false;
  const end = async (action: "commit" | "rollback") => {
    if (ended) return;
    ended = true;
    await state.queue;
    const em = state.em;
    if (em === undefined) return;
    if (action === "rollback" || state.aborted !== undefined) {
      try {
        await em.rollback().catch(() => undefined);
      } finally {
        state.span?.end("rollback");
      }
      if (action === "commit") throw abortedError(state.aborted);
      return;
    }
    try {
      await em.commit();
      state.span?.end("commit");
    } catch (cause) {
      await em.rollback().catch(() => undefined);
      state.span?.end("rollback", true);
      throw new DatabaseError({
        code: "RELKIT_DB_COMMIT_FAILED",
        message:
          "RELKIT_DB_COMMIT_FAILED: the invocation's transaction failed to commit; none of its writes were kept",
        cause: driverCause(cause),
      });
    }
  };
  return Object.freeze({
    port: port(state),
    wrote: () => state.wrote,
    commit: () => end("commit"),
    rollback: () => end("rollback"),
    child: () => openMongoChild(state),
  });
}

/**
 * Opens the session of a nested call: it runs on its caller's transaction with no savepoint. Its
 * `commit` fails when the transaction was aborted; its `rollback` after a write aborts the
 * caller's transaction, since nothing can undo the nested writes alone.
 * @param state - The caller's shared state.
 * @returns The nested session.
 */
function openMongoChild(state: MongoState): InvocationSession {
  let wrote = false;
  return Object.freeze({
    port: port(state, () => (wrote = true)),
    wrote: () => wrote,
    commit: async () => {
      await state.queue;
      if (state.aborted !== undefined) throw abortedError(state.aborted);
    },
    rollback: async () => {
      await state.queue;
      if (wrote) state.aborted ??= new Error("A nested call failed after a write");
    },
    child: () => openMongoChild(state),
  });
}

/**
 * The session outside an invocation: each read and write gets a fresh fork, so each write commits on
 * its own.
 * @param orm - The activation's MikroORM instance.
 * @returns The session.
 */
export function autoMongoSession(orm: MikroORM): SessionPort {
  const fork = () => orm.em.fork() as Manager;
  return Object.freeze({
    dialect: "mongo",
    read: (run) => run(fork()),
    write: (run) => run(fork()),
    clear: () => {},
    entityManager: fork,
    transaction: (run) => fork().transactional((em) => run(transactionSession(em as Manager))),
  } satisfies SessionPort);
}

/**
 * The session of an open MongoDB transaction: reads and writes share its entity manager, and a
 * nested `transaction` runs on the same one.
 * @param em - The transaction's entity manager.
 * @returns The session.
 */
export function transactionSession(em: Manager): SessionPort {
  const session: SessionPort = Object.freeze({
    dialect: "mongo",
    read: (run) => run(em),
    write: (run) => run(em),
    clear: () => em.clear(),
    entityManager: () => em,
    transaction: (run) => run(session),
  } satisfies SessionPort);
  return session;
}
