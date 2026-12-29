/** The fields of a `dev.generation.failed` record, for the terminal and for the Inspector. */
import type { JsonValue } from "relkit/contracts";
import type { Failure } from "relkit/diagnostics/failure";
import { plainLines } from "relkit/diagnostics/failure-printer";

/**
 * Describes a failed generation.
 * @param failure - Why it was not served.
 * @returns The record, which the terminal prints, and its words for a reader of the log.
 */
export function failedGeneration(failure: Failure): Readonly<Record<string, JsonValue>> {
  const [, ...details] = plainLines(failure);

  return {
    message: failure.message,
    ...(details.length === 0 ? {} : { cause: details.join("\n") }),
    failure: failureField(failure),
  };
}

/**
 * Turns a record into a field of a log record.
 * @param failure - The record.
 * @returns The same data without absent fields.
 */
export function failureField(failure: Failure): JsonValue {
  const field: JsonValue = JSON.parse(JSON.stringify(failure));

  return field;
}
