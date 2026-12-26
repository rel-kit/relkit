/**
 * The failure a task hands to its jobs provider. Every provider reads `retry` and `afterMs` from it
 * and ends the run on `"never"`. `defineError` reads an omitted `retry` as `"never"` too, so that hint
 * is taken off a declared error here: only a `retry` its author wrote overrides the task's own policy.
 */
import {
  getDescriptorIdentity,
  isInvocationFailure,
  makeFailure,
  readFailureDetail,
} from "../invocation/index.js";
import { keptDefinitionOf } from "../invocation/kept-definition.js";
import type { TaskDescriptorAny } from "../jobs/index.js";

/**
 * Takes the retry hint off a declared error whose author wrote none.
 * @param task - The task that failed, with the errors it declares.
 * @param failure - What its invocation failed with; a suspension or a defect passes unchanged.
 * @returns The failure for the provider, with the same code, data and private cause.
 */
export function taskFailure(task: TaskDescriptorAny, failure: unknown): unknown {
  if (!isInvocationFailure(failure) || failure.kind !== "application") return failure;
  const declared = task.errors?.find((error) => getDescriptorIdentity(error) === failure.id);
  if (declared === undefined || hasWrittenRetry(declared)) return failure;

  const { retry: _defaulted, ...spec } = failure;
  return makeFailure(spec, readFailureDetail(failure)?.cause);
}

/** Whether the author of an error wrote its `retry`; the descriptor itself reads `"never"` either way. */
function hasWrittenRetry(error: object): boolean {
  return keptDefinitionOf(error)?.options.retry !== undefined;
}
