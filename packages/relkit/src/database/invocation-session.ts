/**
 * The session of one invocation on one database service. Reads before the first write run on a
 * fresh fork; the first write opens a transaction, and every repository write, `database.query`
 * and bulk method then runs in its own savepoint, so a caught failure undoes that call only. Work
 * on the session is queued, so two nested calls started together never interleave savepoints. A
 * nested function call gets a child session that joins the same transaction in a savepoint of its
 * own: its failure undoes its writes and leaves the caller's. `commit` and `rollback` end it once.
 */
import type { MikroORM } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { driverCause } from "./database-failure.js";
import { DatabaseError } from "./database-errors.js";
import { transactionSession } from "./database-context.js";
import type { DatabaseDialect, SessionPort } from "./session.types.js";
import type { InvocationSession } from "./invocation-session.types.js";
import type { DatabaseTelemetry } from "./database-telemetry.types.js";
import { startTransactionSpan, type TransactionSpan } from "./transaction-span.js";
import { openMongoInvocationSession } from "./mongo-session.js";
export type { InvocationSession } from "./invocation-session.types.js";

/** The state the root session and its children share. */
interface SharedState {
  readonly orm: MikroORM;
  readonly dialect: DatabaseDialect;
  /** The transaction's entity manager, once the first write opened it. */
  em?: SqlEntityManager;
  /** The tail of the work queue. */
  queue: Promise<void>;
  /** A counter for unique savepoint names. */
  savepoints: number;
  /** Whether any write ran, for the two-database diagnostic. */
  wrote: boolean;
  /** The tail of the nested calls' savepoint scopes. */
  scopes: Promise<void>;
  /** The service's telemetry, for the transaction span. */
  readonly telemetry?: DatabaseTelemetry;
  /** The transaction's span, from the first write to the commit or the rollback. */
  span?: TransactionSpan | undefined;
}

/**
 * Runs work after everything queued before it.
 * @param state - The shared state.
 * @param work - The work.
 * @returns Its result.
 */
function queued<Value>(state: SharedState, work: () => Promise<Value>): Promise<Value> {
  const result = state.queue.then(work, work);
  state.queue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/**
 * Runs one statement on the transaction's connection.
 * @param em - The transaction's entity manager.
 * @param text - A savepoint statement.
 * @returns Completion.
 */
async function statement(em: SqlEntityManager, text: string): Promise<void> {
  await em.execute(text, [], "run");
}

/**
 * Runs work in a new savepoint of the open transaction: released on success, rolled back to on
 * failure.
 * @param state - The shared state.
 * @param run - The work.
 * @returns Its result.
 */
async function inSavepoint<Value>(
  state: SharedState,
  run: (em: SqlEntityManager) => Promise<Value>,
): Promise<Value> {
  const em = await opened(state);
  const name = `relkit_${(state.savepoints += 1)}`;
  await statement(em, `savepoint ${name}`);
  try {
    const value = await run(em);
    await statement(em, `release savepoint ${name}`);
    return value;
  } catch (error) {
    await statement(em, `rollback to savepoint ${name}`);
    throw error;
  }
}

/**
 * Opens the invocation's transaction on first use.
 * @param state - The shared state.
 * @returns The transaction's entity manager.
 */
async function opened(state: SharedState): Promise<SqlEntityManager> {
  if (state.em !== undefined) return state.em;
  const em = state.orm.em.fork() as SqlEntityManager;
  await em.begin();
  state.em = em;
  state.span = startTransactionSpan(state.telemetry);
  return em;
}

/**
 * Builds the port a session's repositories use.
 * @param state - The shared state.
 * @returns The port.
 */
function port(state: SharedState): SessionPort {
  const fork = () => (state.em ?? state.orm.em.fork()) as SqlEntityManager;
  const session: SessionPort = {
    dialect: state.dialect,
    read: (run) => (state.em === undefined ? run(fork()) : queued(state, () => run(state.em!))),
    write: (run) =>
      queued(state, () => {
        state.wrote = true;
        return inSavepoint(state, run);
      }),
    clear: () => state.em?.clear(),
    entityManager: fork,
    // An explicit transaction inside the invocation is a savepoint whose writes share it.
    transaction: (run) =>
      queued(state, () => {
        state.wrote = true;
        return inSavepoint(state, (em) => run(transactionSession(em, state.dialect)));
      }),
  };
  return Object.freeze(session);
}

/**
 * Opens the session of one invocation on one database service; nothing runs until a query. A
 * MongoDB service gets the session of `mongo-session.ts`, which has no savepoints.
 * @param orm - The activation's MikroORM instance.
 * @param dialect - The entry's dialect.
 * @param telemetry - The service's telemetry, for the transaction span.
 * @returns The session.
 */
export function openInvocationSession(
  orm: MikroORM,
  dialect: DatabaseDialect,
  telemetry?: DatabaseTelemetry,
): InvocationSession {
  if (dialect === "mongo") return openMongoInvocationSession(orm, telemetry);
  const state: SharedState = {
    orm,
    dialect,
    ...(telemetry === undefined ? {} : { telemetry }),
    queue: Promise.resolve(),
    savepoints: 0,
    wrote: false,
    scopes: Promise.resolve(),
  };
  let ended = false;
  const end = async (action: "commit" | "rollback") => {
    if (ended) return;
    ended = true;
    await state.queue;
    const em = state.em;
    if (em === undefined) return;
    if (action === "rollback") {
      try {
        return await em.rollback();
      } finally {
        state.span?.end("rollback");
      }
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
    child: () => openChildSession(state),
  });
}

/**
 * Opens the session of a nested function call: it joins the caller's transaction, and its writes
 * sit in one savepoint that its own `commit` releases and its `rollback` undoes. Children take
 * the scope one after another, so two nested calls started together never nest their savepoints.
 * @param state - The caller's shared state.
 * @returns The child session.
 */
function openChildSession(state: SharedState): InvocationSession {
  let scope: string | undefined;
  let release: (() => void) | undefined;
  let held: Promise<void> | undefined;
  const acquire = () => {
    if (held !== undefined) return held;
    const previous = state.scopes;
    state.scopes = new Promise((resolve) => (release = resolve));
    held = previous;
    return held;
  };
  const enter = async (run: () => Promise<void | object>) => {
    await acquire();
    return queued(state, async () => {
      state.wrote = true;
      const em = await opened(state);
      if (scope === undefined) {
        scope = `relkit_call_${(state.savepoints += 1)}`;
        await statement(em, `savepoint ${scope}`);
      }
      return run();
    });
  };
  const parent = port(state);
  const child: SessionPort = Object.freeze({
    ...parent,
    write: <Value>(run: (em: SqlEntityManager) => Promise<Value>) =>
      enter(() => inSavepoint(state, run) as never) as Promise<Value>,
    transaction: <Value>(run: (session: SessionPort) => Promise<Value>) =>
      enter(
        () => inSavepoint(state, (em) => run(transactionSession(em, state.dialect))) as never,
      ) as Promise<Value>,
  });
  const end = (action: "release" | "rollback to") =>
    queued(state, async () => {
      try {
        if (scope !== undefined && state.em !== undefined)
          await statement(state.em, `${action} savepoint ${scope}`);
      } finally {
        scope = undefined;
        release?.();
      }
    });
  return Object.freeze({
    port: child,
    wrote: () => scope !== undefined,
    commit: () => end("release"),
    rollback: () => end("rollback to"),
    child: () => openChildSession(state),
  });
}
