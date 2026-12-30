/**
 * Builds Problem Details responses that carry the request's trace ID, and turns uncaught errors
 * into a 500 problem.
 */
import type { Context, Hono } from "hono";
import { runHttp } from "./http-effect.js";
import { getRequestState } from "./middleware-utils.js";
import { recordRequestFailure } from "./request-failure.js";
import { thrownFailure } from "./thrown-failure.js";
import { requestOwner, unmatchedOwner } from "./request-owner.js";
import type { ResponseMappingOptions } from "./response-mapping.types.js";
import { problemResponse, type ProblemInput } from "../contracts/problem-details.js";
export {
  isProblemResponse,
  PROBLEM_CONTENT_TYPE,
  problemBody,
  problemResponse,
  type ProblemDetails,
  type ProblemInput,
  type ProblemIssue,
} from "../contracts/problem-details.js";

/** Builds a Problem Details response carrying the request's trace and request IDs.
 * @param context - Request context holding the framework request state.
 * @param input - Status, stable code, safe detail and optional data, issues or headers.
 * @returns The problem response, with `traceId` and `requestId` when the request has them.
 */
export function contextProblem(context: Context, input: ProblemInput): Response {
  const state = getRequestState(context);
  const traceId = input.traceId ?? state?.traceId;
  const requestId = input.requestId ?? state?.requestId;
  return problemResponse({
    ...input,
    ...(traceId === undefined ? {} : { traceId }),
    ...(requestId === undefined ? {} : { requestId }),
  });
}

/** Turns an uncaught error into a 500 problem without internal detail, and logs what failed.
 * @param app - Application shell.
 * @param options - The mode of the log and the root of the project.
 * @returns Nothing; installs the shell's error handler.
 */
export function installProblemDetails(app: Hono, options: ResponseMappingOptions = {}): void {
  app.onError(async (error: Error, context: Context) => {
    const state = getRequestState(context);
    // A client that left gets no answer. The request's own signal says so; RelKit's also ends a
    // request that took too long, whose client still waits.
    if (!context.req.raw.signal.aborted) {
      const owner = requestOwner(context) ?? unmatchedOwner(context.req.path, options.mode);
      await runHttp(
        recordRequestFailure(thrownFailure(error), {
          ...options,
          ...(owner === undefined ? {} : { owner }),
          ...(state === undefined ? {} : { requestId: state.requestId, traceId: state.traceId }),
        }),
      );
    }

    return contextProblem(context, {
      status: 500,
      code: "internal-error",
      detail: "The request failed unexpectedly.",
    });
  });
}
