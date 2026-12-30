/** Gives the failure of an auth command its exit status, and says which files it wrote before. */
import { createFailure, failureOf, systemFailure, type Failure } from "relkit/diagnostics/failure";
import { CliFailureError } from "../cli-errors.js";
import { failWith, recordOf } from "../cli-failure.js";

const CONFIG = "RELKIT_AUTH_CONFIG";

/** What is wrong with the config ends with 2; a failed system call or database with 1. */
const USAGE_CODES: ReadonlySet<string> = new Set([CONFIG, "RELKIT_AUTH_FIELD_UNSUPPORTED"]);

/**
 * Builds the failure of an auth command.
 * @typeParam Thrown - The caught value, narrowed when its record is read.
 * @param thrown - Why the command stopped.
 * @param written - The files it wrote before, relative to the application root.
 * @returns The failure.
 */
export function authFailure<Thrown>(
  thrown: Thrown,
  written: readonly string[] = [],
): CliFailureError {
  if (thrown instanceof CliFailureError && written.length === 0) {
    return thrown;
  }

  const record = coded(thrown);
  const usageExit = USAGE_CODES.has(record.code) ? 2 : 1;
  const exitCode = thrown instanceof CliFailureError ? thrown.exitCode : usageExit;
  if (written.length === 0) {
    return failWith(record, exitCode);
  }

  return failWith(
    {
      ...record,
      message: `The command failed after it wrote ${[...new Set(written)].join(", ")}. ${record.message}`,
      outcome: "After the fix, `relkit auth generate` writes what is missing.",
    },
    exitCode,
  );
}

/** Words RelKit did not write stay in a cause, where the secrets of the connection are masked. */
function coded<Thrown>(thrown: Thrown): Failure {
  const record = recordOf(thrown, CONFIG);

  return failureOf(thrown) === undefined && systemFailure(thrown) === undefined
    ? createFailure({ code: CONFIG, message: "The auth command failed.", causes: [record] })
    : record;
}
