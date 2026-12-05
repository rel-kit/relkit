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
import type { DatabaseInvocation, DatabaseInvocationOptions } from "./database-invocation.types.js";
export type { DatabaseInvocation, DatabaseInvocationOptions } from "./database-invocation.types.js";

/**
 * Opens the sessions of one invocation; each opens nothing until its first query.
 * @param activations - The open database services, by service id.
 * @param parent - The caller's sessions, for a nested call.
 * @returns The invocation's sessions.
 */
export function openDatabaseInvocation(
  activations: ReadonlyMap<string, DatabaseActivation<object>>,
  parent?: DatabaseInvocation,
): DatabaseInvocation {
  const sessions = new Map<string, InvocationSession>();
  const contexts = new Map<string, object>();
  const session = (id: string): InvocationSession => {
    const existing = sessions.get(id);
    if (existing !== undefined) return existing;
    const activation = activations.get(id);
    if (activation === undefined) throw new TypeError(`No database service "${id}" is open`);
    const created =
      parent?.session(id).child() ?? openInvocationSession(activation.orm, activation.dialect);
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
    commit: async () => {
      for (const value of sessions.values()) await value.commit();
    },
    rollback: async () => {
      const results = await Promise.allSettled(
        [...sessions.values()].map((value) => value.rollback()),
      );
      const failed = results.find((result) => result.status === "rejected");
      if (failed !== undefined) throw (failed as PromiseRejectedResult).reason;
    },
  });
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
  const invocation = openDatabaseInvocation(activations, options.parent);
  let value: Value;
  try {
    value = await run(invocation);
    // An abort that lands after the handler returned still discards its writes.
    options.signal?.throwIfAborted();
  } catch (error) {
    await invocation.rollback();
    throw error;
  }
  const written = invocation.written();
  if (written.length > 1)
    options.report?.({
      code: "RELKIT_DB_CROSS_DATABASE",
      message: `One invocation wrote to ${written.join(" and ")}; their commits are separate, so one can keep its writes when the other fails.`,
    });
  await invocation.commit();
  return value;
}
