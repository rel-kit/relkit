/** A cause that is safe to print wherever the words of the error itself are not. */
import {
  createFailure,
  failureOf,
  isFailure,
  systemFailure,
  type Failure,
} from "../diagnostics/failure/index.js";
import { errorSummary } from "./coded-log.js";

/**
 * Names what a provider or a driver threw without quoting it: its words can hold a credential, or
 * the event, job or record it refused. A refused connection and an error of RelKit keep their own
 * sentence; of any other error the kind, the native code and the HTTP status are left.
 * @param thrown - The caught value.
 * @param code - The code of the failure that this is the cause of.
 * @returns The cause, without causes of its own.
 * @example createFailure({ code, message, causes: [namedCause(error, code)] });
 */
export function namedCause(thrown: unknown, code: string): Failure {
  const known = systemFailure(thrown) ?? (isOwn(thrown) ? failureOf(thrown) : undefined);
  if (known !== undefined) {
    const { causes: _causes, output: _output, ...failure } = known;

    return failure;
  }

  const { error = "unknown", error_code: native, error_status: status } = errorSummary(thrown);
  const details = [native, status === undefined ? undefined : `HTTP status ${status}`].filter(
    (detail) => detail !== undefined,
  );

  return createFailure({
    code,
    message: `An error of the kind ${error} was thrown${details.length === 0 ? "" : ` (${details.join(", ")})`}.`,
  });
}

/** An error that only wraps one of RelKit has words of its own, which can quote anything. */
function isOwn(thrown: unknown): boolean {
  if (typeof thrown !== "object" || thrown === null) {
    return false;
  }

  return (
    ("failure" in thrown && isFailure(thrown.failure)) ||
    ("code" in thrown && typeof thrown.code === "string" && thrown.code.startsWith("RELKIT_"))
  );
}
