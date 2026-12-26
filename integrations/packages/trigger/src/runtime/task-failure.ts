/**
 * Tells Trigger.dev what a declared error says about a retry, through the task's `catchError` hook.
 * The hook changes only the decision: the run still fails with the failure the task threw.
 */
import { number, record } from "./task-binding-support.js";

/** What the hook reads: the failure, and the wait Trigger.dev chose, absent when no try is left. */
interface CaughtFailure {
  readonly error: unknown;
  readonly retryDelayInMs?: number;
}

/** The parts of Trigger.dev's `catchError` result that RelKit sets. */
type RetryDecision = { readonly skipRetrying: true } | { readonly retryDelayInMs: number };

/**
 * Decides the retry of a failed attempt.
 * @param caught - The failure and the wait before the next try, if there is one.
 * @returns No retry for `"never"`, a wait of at least `afterMs`, or undefined to keep Trigger.dev's
 *   own decision.
 */
export function retryDecision({ error, retryDelayInMs }: CaughtFailure): RetryDecision | undefined {
  const hint = record(error);
  if (hint?.retry === "never") return { skipRetrying: true };

  const afterMs = number(hint?.afterMs);
  // A wait returned here starts another try even past `maxAttempts`, so none is given without one.
  if (afterMs === undefined || retryDelayInMs === undefined) return undefined;
  return { retryDelayInMs: Math.max(retryDelayInMs, afterMs) };
}
