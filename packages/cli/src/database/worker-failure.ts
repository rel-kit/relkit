/** The failed result of a worker that loads the application: the record, and the exit status. */
import { Schema } from "effect";
import { createFailure, redactFailure } from "relkit/diagnostics/failure";
import { CliFailureError } from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import { failureSchema } from "../failure.schemas.js";

/** A failed run: 2 for usage and configuration, 1 for an operational failure. */
export const WorkerError = Schema.Struct({
  ok: Schema.Literal(false),
  exitCode: Schema.Literals([1, 2]),
  failure: failureSchema,
});
export type WorkerError = typeof WorkerError.Type;

/**
 * Builds the result of a failed run. The secrets are masked in what the application, its driver or
 * its database said. RelKit's own words hold none, and a password such as `postgres` would garble
 * the names and commands in them.
 * @param error - The failure, with its exit status.
 * @param secrets - Values of the application that no text may show.
 * @returns The result the worker writes.
 */
export function workerError(error: CliFailureError, secrets: readonly string[] = []): WorkerError {
  const { code, message, exitCode, failure } = error;

  return {
    ok: false,
    exitCode: exitCode === 2 ? 2 : 1,
    failure: redactFailure(createFailure(failure ?? { code, message }, secrets)),
  };
}

/**
 * Restores the failure of a run on the side of the command.
 * @param result - What the worker wrote.
 * @returns The failure of the command.
 */
export function workerFailure({ failure, exitCode }: WorkerError): CliFailureError {
  return failWith(failure, exitCode);
}

/**
 * Reads the values of a connection that a driver may repeat in its error.
 * @param url - The URL of the connection.
 * @returns The password and the URL.
 */
export function connectionSecrets(url: string | undefined): readonly string[] {
  if (url === undefined) {
    return [];
  }

  const { password = "" } = URL.canParse(url) ? new URL(url) : {};

  return [url, password, decoded(password)].filter((value) => value !== "");
}

function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    // A lone "%" stands for itself, and the text as it is written is masked already.
    return text;
  }
}
