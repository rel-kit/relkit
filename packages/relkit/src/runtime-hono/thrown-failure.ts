/** Describes what a request failed with: an error, a failed function or a value a schema refused. */
import { failureOf } from "../diagnostics/failure/index.js";
import {
  InvocationValidationError,
  isInvocationFailure,
  readFailureDetail,
} from "../invocation/index.js";
import { UndeclaredError } from "../invocation/undeclared-error.js";
import { validatedValue } from "../invocation/validated-value.js";
import type { InvocationFailure } from "../runtime-effect/index.js";
import { orElse, type RequestFailure } from "./request-failure.js";
import { valueFindings } from "./value-findings.js";

/** The code of an error RelKit did not expect. */
const UNEXPECTED = "RELKIT_UNEXPECTED_DEFECT";

/** Holds a thrown value that is no `Error` on its way through Hono. */
class ThrownValue extends Error {
  readonly thrown: unknown;

  constructor(thrown: unknown) {
    super(typeof thrown === "string" ? thrown : `A thrown ${typeof thrown} is not an error.`);
    this.thrown = thrown;
  }
}

/**
 * Gives Hono an `Error`: any other thrown value would pass its error handler, and the request would
 * end without a request ID or a log.
 * @param thrown - The caught value.
 * @returns The same error, or one that holds the value.
 */
export function thrownError(thrown: unknown): Error {
  return thrown instanceof Error ? thrown : new ThrownValue(thrown);
}

/**
 * Describes an error that code of the application threw outside a function's own result.
 * @param error - The caught value.
 * @returns The failure, with the error's own `RELKIT_*` code when it has one. A failed function the
 *   code called is described as that function's failure.
 */
export function thrownFailure(error: unknown): RequestFailure {
  const thrown = error instanceof ThrownValue ? error.thrown : error;
  if (isInvocationFailure(thrown)) {
    return invocationFailure(thrown);
  } else if (thrown instanceof InvocationValidationError) {
    return refusedValue(thrown);
  }

  return { code: ownCode(error) ?? UNEXPECTED, type: "UnexpectedDefect", thrown: error };
}

/**
 * Describes a failed function.
 * @param failure - The normalized failure, whose private cause may hold diagnostics.
 * @returns The failure, with the function that failed when it is known.
 */
export function invocationFailure(failure: InvocationFailure): RequestFailure {
  const { cause, stack } = readFailureDetail(failure) ?? {};
  if (cause instanceof InvocationValidationError) {
    return refusedValue(cause);
  } else if (cause instanceof UndeclaredError) {
    const { functionId } = cause;

    return {
      code: cause.code,
      type: "UndeclaredError",
      summary: cause.message,
      findings: refusedFields(cause),
      ...(functionId === undefined ? {} : { functionId }),
    };
  }

  const own = failure.code === UNEXPECTED ? ownCode(cause) : undefined;

  return {
    code: own ?? failure.code,
    type: failure._tag,
    thrown: cause,
    ...(typeof stack === "string" ? { stack } : {}),
  };
}

/**
 * Describes an input or a return value that a function's schema refused.
 * @param error - The validation error.
 * @returns The failure, without the words of the schema library.
 */
export function refusedValue(error: InvocationValidationError): RequestFailure {
  const functionId = validatedValue(error)?.functionId;
  const input = error.phase === "input";

  return {
    code: error.code,
    type: input ? "InputValidation" : "OutputValidation",
    summary: input
      ? "The function was called with an input that its input schema refuses."
      : "The function returned a value that its output schema refuses.",
    findings: refusedFields(error),
    ...(functionId === undefined ? {} : { functionId }),
  };
}

/** Lines about a refused value by field, type and kind; none for an error that did not keep it. */
function refusedFields(error: object): () => readonly string[] {
  return () => {
    const refused = validatedValue(error);

    return refused === undefined
      ? []
      : valueFindings(refused.schema, refused.value, refused.issues);
  };
}

/** The application may have put anything on its error, also an accessor that throws. */
function ownCode(thrown: unknown): string | undefined {
  return orElse(() => failureOf(thrown)?.code, undefined);
}
