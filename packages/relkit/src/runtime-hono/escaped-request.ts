/** Logs a failure of a request that no route, middleware or error handler of the application saw. */
import { Effect } from "effect";
import { httpLoggerLayer } from "./http-logging.js";
import type { HttpLoggingOptions } from "./http-logging.types.js";
import { outerHttpState } from "./http-span.js";
import { recordRequestFailure } from "./request-failure.js";
import { thrownFailure } from "./thrown-failure.js";
import { unmatchedOwner } from "./request-owner.js";
import type { ResponseMappingOptions } from "./response-mapping.types.js";

/** The parts of the application's options that decide what is logged, and where. */
export interface EscapedRequestOptions extends HttpLoggingOptions {
  readonly responseMapping?: ResponseMappingOptions;
}

/**
 * Writes the one log record of a request that failed outside the application.
 * @param request - The request, or undefined when it failed before it was accepted.
 * @param error - The caught value.
 * @param options - The application's options.
 */
export function recordEscapedRequest(
  request: Request | undefined,
  error: unknown,
  { responseMapping = {}, ...logging }: EscapedRequestOptions,
): void {
  const state = request === undefined ? undefined : outerHttpState(request);
  const owner =
    request === undefined
      ? undefined
      : unmatchedOwner(new URL(request.url).pathname, responseMapping.mode);

  Effect.runSync(
    recordRequestFailure(thrownFailure(error), {
      ...responseMapping,
      ...(owner === undefined ? {} : { owner }),
      ...(state === undefined ? {} : { requestId: state.requestId, traceId: state.traceId }),
    }).pipe(Effect.provide(httpLoggerLayer(logging))),
  );
}
