/**
 * Runs one invocation with a session per database service: the handler's repositories are bound to
 * them, a returned value commits every opened transaction before the caller sees the value, and a
 * throw, a declared error or an abort rolls them back. A failed commit fails the invocation with
 * `RELKIT_DB_COMMIT_FAILED`. A nested call passes its caller's sessions as `parent` and joins them
 * in a savepoint. Writing to two databases in one invocation is reported, since nothing makes the
 * two commits atomic.
 */
import type { DatabaseActivation } from "./activate-database.types.js";
import { openInvocationSession, type InvocationSession } from "./invocation-session.js";
import { createHeldSends, type HeldSendOutcome } from "./held-sends.js";
import type { DatabaseInvocation, DatabaseInvocationOptions } from "./database-invocation.types.js";
export type { DatabaseInvocation, DatabaseInvocationOptions } from "./database-invocation.types.js";
import type { TransactionModeSource } from "./database-invocation.types.js";
import { routedSession, type InvocationRouting } from "./replica-session.js";

/**
 * Opens the sessions of one invocation; each opens nothing until its first query. A nested call's
 * publishes and triggers go to its caller when it commits, and are dropped when it rolls back.
 * @param activations - The open database services, by service id.
 * @param parent - The caller's sessions, for a nested call.
 * @param settled - Receives the outcome of each held send.
 * @param routing - The function's database access and the caller's causal token (Labs).
 * @returns The invocation's sessions.
 */
export function openDatabaseInvocation(
  activations: ReadonlyMap<string, DatabaseActivation<object>>,
  parent?: DatabaseInvocation,
  settled?: (outcome: HeldSendOutcome) => void,
  routing?: InvocationRouting,
): DatabaseInvocation {
  const sessions = new Map<string, InvocationSession>();
  const contexts = new Map<string, object>();
  // A nested call records its dropped sends where its caller records its own.
  const record = settled ?? parent?.settle;
  const held = createHeldSends(record);
  const session = (id: string): InvocationSession => {
    const existing = sessions.get(id);
    if (existing !== undefined) return existing;
    const activation = activations.get(id);
    if (activation === undefined) throw new TypeError(`No database service "${id}" is open`);
    const opened =
      parent?.session(id).child() ??
      openInvocationSession(activation.orm, activation.dialect, activation.telemetry);
    // A nested call's session is already routed by its caller's.
    const created =
      routing === undefined || parent !== undefined
        ? opened
        : routedSession(opened, activation.replicaSet, routing);
    sessions.set(id, created);
    return created;
  };
  return Object.freeze({
    session,
    database: (id: string) => {
      const cached = contexts.get(id);
      if (cached !== undefined) return cached;
      const context = activations.get(id)!.bind(session(id).port) as object;
      contexts.set(id, context);
      return context;
    },
    written: () => [...sessions].filter(([, value]) => value.wrote()).map(([id]) => id),
    hold: held.hold,
    settle: (outcome: HeldSendOutcome) => record?.(outcome),
    flush: held.flush,
    drop: () => void held.drop(),
    commit: async () => {
      for (const value of sessions.values()) await value.commit();
      if (parent !== undefined) for (const send of held.take()) parent.hold(send);
    },
    rollback: async () => {
      if (parent !== undefined) held.drop();
      const results = await Promise.allSettled(
        [...sessions.values()].map((value) => value.rollback()),
      );
      const failed = results.find((result) => result.status === "rejected");
      if (failed !== undefined) throw (failed as PromiseRejectedResult).reason;
    },
  });
}

/** How long a transaction may stay open before it is reported, in milliseconds. */
const LONG_TRANSACTION_MS = 5_000;

/**
 * Reports, once, a transaction still open past the threshold; the transaction is not cut.
 * @param invocation - The invocation's sessions.
 * @param options - The threshold, the function and the sink.
 * @returns The timer, cleared when the invocation ends.
 */
function watchLongTransaction(
  invocation: DatabaseInvocation,
  options: DatabaseInvocationOptions,
): ReturnType<typeof setTimeout> {
  const limit = options.longTransactionMs ?? LONG_TRANSACTION_MS;
  const started = Date.now();
  const timer = setTimeout(() => {
    const written = invocation.written();
    if (written.length === 0) return;
    options.report?.({
      code: "RELKIT_DB_LONG_TRANSACTION",
      message: `${options.functionId ?? "An invocation"} has held a transaction on ${written.join(" and ")} for ${Date.now() - started} ms; set transaction: "per-call" for long work.`,
    });
  }, limit);
  // The timer must not keep a process alive that is otherwise done.
  (timer as { unref?: () => void }).unref?.();
  return timer;
}

/**
 * The transaction mode of a function: the declared one, else `"per-call"` for an agent function
 * and `"invocation"` for every other function.
 * @param node - The function's graph node.
 * @returns The mode.
 */
export function transactionModeOf(
  node: TransactionModeSource | undefined,
): "per-call" | "invocation" {
  if (node?.transaction !== undefined) return node.transaction;
  return node?.generated?.generatedBy === "agent" ? "per-call" : "invocation";
}

/**
 * Runs an invocation's handler with its database sessions and ends them by its outcome.
 * @typeParam Value - The handler's result.
 * @param activations - The open database services, by service id.
 * @param options - The abort signal, the caller's sessions and the diagnostic sink.
 * @param run - Runs the handler with the sessions.
 * @returns The handler's result, after the commit.
 * @throws The handler's failure after the rollback, or `RELKIT_DB_COMMIT_FAILED`.
 */
export async function runDatabaseInvocation<Value>(
  activations: ReadonlyMap<string, DatabaseActivation<object>>,
  options: DatabaseInvocationOptions,
  run: (invocation: DatabaseInvocation) => Promise<Value>,
): Promise<Value> {
  const invocation = openDatabaseInvocation(
    activations,
    options.parent,
    options.settled,
    options.routing,
  );
  const watch = watchLongTransaction(invocation, options);
  let value: Value;
  try {
    value = await run(invocation);
    // An abort that lands after the handler returned still discards its writes.
    options.signal?.throwIfAborted();
  } catch (error) {
    clearTimeout(watch);
    invocation.drop();
    await invocation.rollback();
    throw error;
  }
  clearTimeout(watch);
  const written = invocation.written();
  if (written.length > 1)
    options.report?.({
      code: "RELKIT_DB_CROSS_DATABASE",
      message: `One invocation wrote to ${written.join(" and ")}; their commits are separate, so one can keep its writes when the other fails.`,
    });
  try {
    await invocation.commit();
  } catch (error) {
    invocation.drop();
    throw error;
  }
  // Held publishes and triggers leave only after the commit, at most once.
  if (options.parent === undefined) await invocation.flush(options.report);
  return value;
}
