/**
 * The counts that admission checks take over every thread of an application or a principal.
 *
 * A store that keeps the whole state in one value (the local filesystem store) answers them by
 * scanning the threads. A store that keeps one key per thread (Redis) loads only the threads an
 * operation names; it attaches what the threads it did not load contribute under
 * {@link AGENT_STATE_UNLOADED}, and each count below adds that to what the loaded threads hold.
 */
import type { LocalAgentState, LocalAgentThread } from "./state.js";
import { encodedBytes } from "./common.js";

/** Key of the counts a partial state carries for the threads it did not load. */
export const AGENT_STATE_UNLOADED: unique symbol = Symbol.for("relkit.agent-state.unloaded");

/** What the threads absent from a partial state contribute to the admission counts. */
export interface AgentStateUnloaded {
  /** Active runs (accepted or running) of the application. */
  readonly activeRuns: number;
  /** Controls of the application that are accepted or processing. */
  readonly pendingControls: number;
  /** Encoded bytes of the application's state. */
  readonly encodedBytes: number;
  /** Active runs of one principal, by scope key. */
  ownerActiveRuns(scopeKey: string): number;
  /** Threads of one principal, by scope key. */
  ownerThreads(scopeKey: string): number;
}

/**
 * Counts a thread's runs that hold application run capacity.
 * @param thread - Stored thread.
 * @returns How many of its runs are accepted or running.
 */
export function threadActiveRuns(thread: LocalAgentThread): number {
  return Object.values(thread.runs).filter(
    (run) => run.status === "accepted" || run.status === "running",
  ).length;
}

/**
 * Counts a thread's controls that hold application control capacity.
 * @param thread - Stored thread.
 * @returns How many of its controls are accepted or processing.
 */
export function threadPendingControls(thread: LocalAgentThread): number {
  return Object.values(thread.controls).filter(
    (item) => item.receipt.status === "accepted" || item.receipt.status === "processing",
  ).length;
}

/**
 * Counts the application's active runs.
 * @param state - Complete or partial state.
 * @returns Active runs over every thread.
 */
export function applicationActiveRuns(state: LocalAgentState): number {
  return sum(Object.values(state.threads), threadActiveRuns) + (unloaded(state)?.activeRuns ?? 0);
}

/**
 * Counts one principal's active runs.
 * @param state - Complete or partial state. @param scopeKey - The principal's scope key.
 * @returns Active runs over the principal's threads.
 */
export function principalActiveRuns(state: LocalAgentState, scopeKey: string): number {
  const loaded = Object.values(state.threads).filter((thread) => thread.scopeKey === scopeKey);
  return sum(loaded, threadActiveRuns) + (unloaded(state)?.ownerActiveRuns(scopeKey) ?? 0);
}

/**
 * Counts one principal's threads.
 * @param state - Complete or partial state. @param scopeKey - The principal's scope key.
 * @returns The principal's threads.
 */
export function principalThreads(state: LocalAgentState, scopeKey: string): number {
  const loaded = Object.values(state.threads).filter((thread) => thread.scopeKey === scopeKey);
  return loaded.length + (unloaded(state)?.ownerThreads(scopeKey) ?? 0);
}

/**
 * Counts the application's pending controls.
 * @param state - Complete or partial state.
 * @returns Accepted or processing controls over every thread.
 */
export function applicationPendingControls(state: LocalAgentState): number {
  return (
    sum(Object.values(state.threads), threadPendingControls) +
    (unloaded(state)?.pendingControls ?? 0)
  );
}

/**
 * Measures the application's state.
 * @param state - Complete or partial state.
 * @returns Encoded bytes of the state.
 */
export function stateEncodedBytes(state: LocalAgentState): number {
  return encodedBytes(state) + (unloaded(state)?.encodedBytes ?? 0);
}

/** Reads the counts a partial state carries. @param state - State. @returns The counts, if any. */
function unloaded(state: LocalAgentState): AgentStateUnloaded | undefined {
  return (state as { readonly [AGENT_STATE_UNLOADED]?: AgentStateUnloaded })[AGENT_STATE_UNLOADED];
}

/** Sums a count over threads. @returns The total. */
function sum(threads: readonly LocalAgentThread[], count: (thread: LocalAgentThread) => number) {
  return threads.reduce((total, thread) => total + count(thread), 0);
}
