/** Says what `relkit add` did not do, once its rollback has settled. */
import type { AddRequest } from "create-relkit/add-types";
import type { Failure } from "relkit/diagnostics/failure";
import { generatorCleanupFailures, transferCleanupFailures } from "create-relkit/generator-cleanup";
import { failWith, recordOf } from "./cli-failure.js";
import {
  cliAdapterError,
  cliOriginalError,
  type CliAdapterError,
  type CliFailureError,
} from "./cli-errors.js";
import { CLI_EXIT_CODES } from "./main-support.js";
import { couldNotAdd } from "./scaffolding/add-check-failure.js";

/**
 * Adds the headline and the outcome to a failed `relkit add`.
 * @param wrapped - The failure, after the files were restored.
 * @param request - What was being added, when the command got that far.
 * @returns The same failure with both; a stop and a usage error stay as they are.
 */
export function scaffoldFailure(wrapped: CliAdapterError, request?: AddRequest): CliAdapterError {
  const error = cliOriginalError(wrapped);
  const exitCode = error instanceof Error && "exitCode" in error ? error.exitCode : undefined;
  if (exitCode === CLI_EXIT_CODES.usage || exitCode === CLI_EXIT_CODES.sigint) {
    return wrapped;
  }

  const record = recordOf(error);
  // A program that did not end changes no file.
  const unrestored = generatorCleanupFailures(error).filter(
    ({ operation }) => operation !== "process",
  );
  const left = new Set(unrestored.flatMap(({ files = [] }) => files));

  const failed = failWith({
    ...record,
    ...(request === undefined ? {} : { headline: `${couldNotAdd(request)}.` }),
    ...(record.causes === undefined
      ? {}
      : { causes: record.causes.map((cause) => withoutRollback(cause, left)) }),
    // The cleanup failure above this line names the files.
    outcome:
      unrestored.length > 0
        ? "Not every change could be undone."
        : (record.outcome ?? "Nothing was changed."),
  });

  return cliAdapterError(wrapped.operation, transferCleanupFailures(error, failed));
}

/**
 * Names the files a failed rollback left changed, beside the reason it failed.
 * @param cause - The error that stopped the rollback.
 * @param files - The files, relative to the project.
 * @returns The failure of the cleanup.
 */
export function rollbackFailure(cause: unknown, files: readonly string[]): CliFailureError {
  const { message, found } = recordOf(cause);

  return failWith({
    code: "RELKIT_CLI_CLEANUP_FAILED",
    message:
      files.length === 0
        ? message
        : `${message} These files could not be restored and are still changed: ${files.join(", ")}.`,
    ...(found === undefined ? {} : { found }),
  });
}

/** A file that is still there is not marked as rolled back. */
function withoutRollback(cause: Failure, left: ReadonlySet<string>): Failure {
  if (cause.where === undefined || !left.has(cause.where.file)) {
    return cause;
  }

  const { owner: _owner, ...where } = cause.where;

  return { ...cause, where };
}
