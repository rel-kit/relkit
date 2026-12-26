/**
 * Tells Inngest what a declared error says about a retry. Inngest reads that from its own error
 * classes, so a failure that carries a hint is thrown as one of them, with itself as the cause. Any
 * other value is thrown as it is and follows the function's `retries`.
 */
import { NonRetriableError, RetryAfterError } from "inngest";
import { record } from "./task-binding-support.js";

/**
 * The wait of a task's retry policy: `mapInngestPolicy` accepts no other than 1 s, doubled per try, to
 * 30 s. `RetryAfterError` replaces Inngest's own wait, so `afterMs` alone could shorten it.
 * @param attempt - Zero-based attempt that failed.
 * @returns Milliseconds before the next try.
 */
const policyDelay = (attempt: number) => Math.min(30_000, 1_000 * 2 ** attempt);

/**
 * Translates the failure of a task for Inngest.
 * @param failure - What the task executor rejected with.
 * @param attempt - Zero-based attempt that failed.
 * @returns The value to throw: `"never"` ends the run, `afterMs` is the shortest wait before the next try.
 */
export function inngestFailure(failure: unknown, attempt: number): unknown {
  const { message, retry, afterMs } = record(failure) ?? {};
  if (typeof message !== "string") return failure;
  if (retry === "never") return new NonRetriableError(message, { cause: failure });
  if (typeof afterMs === "number") {
    const wait = Math.max(afterMs, policyDelay(attempt));
    return new RetryAfterError(message, wait, { cause: failure });
  }
  return failure;
}
