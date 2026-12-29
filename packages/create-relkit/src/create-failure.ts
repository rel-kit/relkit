/** Prints why a project was not created, and what could not be cleaned up afterwards. */

import { causeOf, createFailure } from "relkit/diagnostics/failure";
import { printFailure, type OutputForm } from "relkit/diagnostics/failure-printer";
import type { GenerateProjectError } from "./generate-types.js";
import { generatorCleanupFailures } from "./generator-cleanup.js";

const COMMAND = "create";
const CLEANUP_FAILED = "RELKIT_CLI_CLEANUP_FAILED";

/**
 * Prints a failed creation: the stop line for a stop, else the failure, then a failed cleanup.
 * @param error - The public failure.
 * @param form - How the invocation prints.
 */
export function reportCreationFailure(error: GenerateProjectError, form: OutputForm): void {
  const { code, message, exitCode, failure } = error;
  const outcome = "The project was not created.";
  // Answering a question with Ctrl+C or Escape is a stop, as a signal is.
  const stopped = code === "RELKIT_INTERRUPTED" || code === "RELKIT_CREATE_CANCELLED";
  if (stopped && exitCode !== 1 && !form.json) {
    process.stderr.write("Stopped.\n");
  } else {
    write(createFailure({ outcome, ...(failure ?? { code, message }) }), form);
  }

  const left = generatorCleanupFailures(error);
  if (left.length > 0) {
    // Under --json the result is the one document on stdout, so the warning goes to stderr as text.
    write(
      createFailure({
        code: CLEANUP_FAILED,
        severity: "warning",
        message: `Cleanup failed after the command: ${left.map((entry) => entry.operation).join(", ")}.`,
        causes: left.map((entry) => causeOf(entry.cause, CLEANUP_FAILED)),
      }),
      { ...form, json: false },
    );
  }
}

/**
 * Prints one record.
 * @param failure - The record.
 * @param form - How the invocation prints.
 */
function write(failure: Parameters<typeof printFailure>[0], form: OutputForm): void {
  const { stream, lines } = printFailure(failure, form, COMMAND);
  process[stream].write(`${lines.join("\n")}\n`);
}
