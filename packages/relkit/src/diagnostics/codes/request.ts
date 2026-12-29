/** Codes in the log record of a request that ended in a 500. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const requestCodes = [
  {
    code: "RELKIT_ERROR_UNDECLARED",
    title: "Error is not declared",
    happened:
      "A function failed with an error it does not declare, with data its declaration refuses, or with an error its route has no response for.",
    fix: "Add the error to the function's `errors` and to the route's responses, or fix the data the function passes to `context.fail`.",
  },
  {
    code: "RELKIT_RESPONSE_INVALID",
    title: "Response cannot be sent",
    happened:
      "What a request produced does not match the response its route declares, or cannot be written as JSON.",
    fix: "Return what the route's `response` schema describes, with JSON values only, or change the schema.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
