import type { RequestOwner } from "./request-owner.js";
import type { ResponseSchemaEntries } from "./response-mapping-utils.js";

/** Contract for response mode used by response mapping. */
export type ResponseMode = "development" | "test" | "production";

/** response mapping options configuring dependencies, callbacks and runtime policy. */
export interface ResponseMappingOptions {
  readonly mode?: ResponseMode;
  readonly responseSchemas?: ResponseSchemaEntries;
  readonly signal?: AbortSignal;
  readonly responseId?: string;
  /** Trace ID added to Problem Details bodies. */
  readonly traceId?: string;
  /** Request ID added to Problem Details bodies; equals the response's `x-request-id`. */
  readonly requestId?: string;
  /** Whose code answers the request, which the log of a failure names. */
  readonly owner?: RequestOwner;
  /** Absolute root of the project, so a development log can name the line that threw. */
  readonly projectRoot?: string;
}
