/** Records the cause of an internal failure in the log and the trace, never in the response. */
import type { InvocationFailure } from "../runtime-effect/index.js";
import { Effect } from "effect";
import {
  recordRequestFailure,
  type RequestFailure,
  type RequestFailureOptions,
} from "./request-failure.js";
import { internalErrorResponse } from "./response-mapping-utils.js";
import { invocationFailure } from "./thrown-failure.js";

/** Writes one error log record and one `exception` event on the request span for a provider or
 * defect failure. Development records the redacted cause (name, message, stack), the function and
 * the refused fields; every other mode records only the failure's identity, without message text.
 * @param failure - Normalized invocation failure whose private cause may contain diagnostics.
 * @param options - The mode, the owner and the IDs of the request.
 * @returns Whether the failure was recorded; it never fails.
 */
export const recordInternalFailure = Effect.fn("ResponseMapping.recordInternalFailure")(function* (
  failure: InvocationFailure,
  options: RequestFailureOptions,
) {
  if (failure.kind !== "provider" && failure.kind !== "defect") {
    return false;
  }

  yield* recordRequestFailure({ ...invocationFailure(failure), kind: failure.kind }, options);

  return true;
});

/** Records a failure and answers with the generic 500, so no such answer goes without a record.
 * @param failure - Why the request failed.
 * @param options - The mode, the owner and the IDs of the request.
 * @returns An effect yielding the safe response.
 */
export const failedResponse = Effect.fn("ResponseMapping.failedResponse")(function* (
  failure: RequestFailure,
  options: RequestFailureOptions,
) {
  yield* recordRequestFailure(failure, options);

  return internalErrorResponse(options);
});
