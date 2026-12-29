/** Encodes response bodies and maps runtime failures to their Problem Details responses. */
import type { HttpTriggerRegistration } from "../graph/index.js";
import type { InvocationFailure } from "../runtime-effect/index.js";
import { Effect } from "effect";
import { problemBody, problemResponse, type ProblemInput } from "./problem-details.js";
import { failedResponse, recordInternalFailure } from "./response-mapping-provider.js";
import {
  findResponse,
  internalErrorResponse,
  problemIds,
  jsonResponse,
  responseStatus,
} from "./response-mapping-utils.js";
import { refusedResponse, unwritable } from "./response-mapping-validation.js";
import type { ResponseMappingOptions } from "./response-mapping.types.js";

/** Encodes a problem; data that cannot be serialized becomes the safe 500 problem.
 * @param input - Problem fields.
 * @param options - The mode, the owner and the IDs of the request, for the log of a failure.
 * @returns An effect yielding the problem response.
 */
export const encodeProblem = Effect.fn("ResponseMapping.encodeProblem")(
  (input: ProblemInput, options: ResponseMappingOptions) =>
    Effect.try({ try: () => problemResponse(input), catch: (cause) => cause }).pipe(
      Effect.catch((cause) => failedResponse(unwritable(cause), options)),
    ),
);

/** Converts a serializable application value; invalid JSON values become safe HTTP failures.
 * @param value - Value inspected, validated or projected by this operation.
 * @param status - HTTP status associated with the observed response or lifecycle event.
 * @param options - The mode, the owner and the IDs of the request, for the log of a failure.
 * @returns An effect yielding serialized JSON or a safe HTTP 500 response when serialization fails.
 */
export const encodeJson = Effect.fn("ResponseMapping.encodeJson")(
  (value: unknown, status: number, options: ResponseMappingOptions = {}) =>
    Effect.try({ try: () => jsonResponse(value, status), catch: (cause) => cause }).pipe(
      Effect.catch((cause) => failedResponse(unwritable(cause), options)),
    ),
);

/** Map a non-application failure to its declared response or bounded transport fallback.
 * @param trigger - Route declarations used to select an outcome-specific response.
 * @param failure - Normalized provider, cancellation, timeout or defect failure.
 * @param options - Runtime exposure mode and optional response schemas.
 * @returns An effect yielding a validated public failure response without native cause details
 *   in any mode.
 */
export const genericFailureResponse = Effect.fn("ResponseMapping.genericFailure")(function* (
  trigger: HttpTriggerRegistration,
  failure: InvocationFailure,
  options: ResponseMappingOptions,
) {
  const { kind, outcome } = failure;
  const declaration = findResponse(trigger, [outcome, kind]);
  const defaults: Record<
    string,
    { readonly status: number; readonly code: string; readonly detail: string }
  > = {
    provider: {
      status: 502,
      code: "provider-failure",
      detail: "A dependency of this request failed.",
    },
    "provider-failure": {
      status: 502,
      code: "provider-failure",
      detail: "A dependency of this request failed.",
    },
    cancellation: { status: 499, code: "cancelled", detail: "The request was cancelled." },
    cancelled: { status: 499, code: "cancelled", detail: "The request was cancelled." },
    timeout: { status: 504, code: "timeout", detail: "The request timed out." },
    defect: { status: 500, code: "internal-error", detail: "The request failed unexpectedly." },
  };
  const selected = defaults[outcome] ??
    defaults[kind] ?? {
      status: 500,
      code: "internal-error",
      detail: "The request failed unexpectedly.",
    };
  // The cause goes to the log and the trace; the response names only the failure class.
  const recorded = yield* recordInternalFailure(failure, options);
  const status = responseStatus(declaration, selected.status);
  const problem = problemBody({
    status,
    code: selected.code,
    detail: selected.detail,
    ...problemIds(options),
  });
  const refused = yield* refusedResponse(trigger, declaration, problem, options);
  if (refused === undefined) return yield* encodeProblem({ ...problem, status }, options);
  // One request writes one record, and the failure behind this one says more.
  return recorded ? internalErrorResponse(options) : yield* failedResponse(refused, options);
});
