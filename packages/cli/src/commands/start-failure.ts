/** Says why `relkit start` does not serve, with the server's own error where it gave one. */
import { constants } from "node:os";
import {
  causeOf,
  systemFailure,
  type Failure,
  type FailureInput,
} from "relkit/diagnostics/failure";
import {
  cliAdapterError,
  cliOriginalError,
  isMissingFile,
  type CliAdapterError,
  type CliFailureError,
} from "../cli-errors.js";
import { failWith } from "../cli-failure.js";
import {
  APP_EXITED,
  APP_START_FAILED,
  SLOW_START,
} from "../supervisor/application-failure-codes.js";
import { loggedFailure } from "./logged-failure.js";
import {
  loggedFailures,
  serverOutputTail,
  stoppingFailure,
  type ServerOutput,
} from "./start-output.js";

const NOT_READY = "RELKIT_START_NOT_READY";

/** What the last line says when the server never served. */
const NOT_STARTED = "The server did not start.";

/** What to do about an error of a built server, which is one file without the lines of the source. */
const FIND_ERROR =
  "Run `relkit dev` to see the file and line of the error, fix it, then run `relkit build`.";

/** What to look for when a process ended without an error. */
const SILENT_EXIT = "Look for a call of `process.exit`, or for a system that ran out of memory.";

/**
 * Builds the failure of a server that ended before it was ready.
 * @param exitCode - Exit status of its process.
 * @param output - The end of what it printed.
 * @returns The error the server logged, else one that shows what it printed.
 */
export function exitedBeforeReady(exitCode: number, output: ServerOutput): CliFailureError {
  const reason = stoppingFailure(output);
  const text = serverOutputTail(output, reason === undefined ? [] : [reason]);

  return failWith({
    ...(reason ?? {
      code: APP_START_FAILED,
      message: `The server ${ending(exitCode)} before it was ready.`,
    }),
    ...((reason?.code ?? APP_START_FAILED) === APP_START_FAILED
      ? { fix: { text: reason === undefined && text === undefined ? SILENT_EXIT : FIND_ERROR } }
      : {}),
    ...printed(text),
    outcome: NOT_STARTED,
  });
}

/**
 * Builds the failure of a server that runs and does not become ready.
 * @param timeoutMs - How long it had.
 * @param lastError - The last failed health request, when the server did not answer.
 * @param output - The end of what the server printed.
 * @returns The failure, with the error the server logged as its cause.
 */
export function notReady(
  timeoutMs: number,
  lastError: CliAdapterError | undefined,
  output: ServerOutput,
): CliFailureError {
  const logged = loggedFailures(output);
  const causes = logged.length === 0 ? unanswered(lastError) : logged;

  return failWith({
    code: NOT_READY,
    message: `The server did not become ready within ${timeoutMs / 1_000} seconds.`,
    // The address in the last error is the server's own, so its advice would mislead.
    ...(logged.length === 0 ? { fix: { text: SLOW_START } } : {}),
    ...(causes.length === 0 ? {} : { causes }),
    ...printed(serverOutputTail(output, logged)),
    outcome: NOT_STARTED,
  });
}

/**
 * Builds the failure of a server that ended by itself after it was ready.
 * @param exitCode - Exit status of its process, which becomes that of the command.
 * @param output - The end of what it printed.
 * @returns The failure, with the error as the server printed it.
 */
export function exitedAfterReady(exitCode: number, output: ServerOutput): CliFailureError {
  // An error logged long before is not the reason; one in the last line is.
  const reason = loggedFailure(output.lines.at(-1) ?? "");
  const text = serverOutputTail(output, reason === undefined ? [] : [reason]);

  return failWith(
    {
      code: APP_EXITED,
      message: `The server ${ending(exitCode)} while it was serving.`,
      fix: { text: reason === undefined && text === undefined ? SILENT_EXIT : FIND_ERROR },
      ...(reason === undefined ? {} : { causes: [reason] }),
      ...printed(text),
      outcome: "The server stopped.",
    },
    exitCode,
  );
}

/**
 * Names the runtime that could not be started.
 * @param error - The failed spawn.
 * @param command - The command, with the runtime first.
 * @returns The failure of a program that is not installed; any other error is unchanged.
 */
export function missingRuntime(
  error: CliAdapterError,
  command: readonly string[],
): CliAdapterError {
  if (!isMissingFile(error)) {
    return error;
  }

  const [program = "node"] = command;
  const [name, other] = program.endsWith("bun") ? ["Bun", "node"] : ["Node.js", "bun"];

  return cliAdapterError(
    error.operation,
    failWith({
      code: "RELKIT_START_RUNTIME_MISSING",
      message: `The build runs on ${name}, and \`${program}\` was not found.`,
      fix: {
        text: `Install ${name}, or build for the other runtime:`,
        command: `relkit build --runtime ${other}`,
      },
    }),
  );
}

/**
 * Builds the failure of a server that outlived its limit.
 * @param message - What is still open.
 * @returns The failure.
 */
export function stopTimeout(message: string): CliFailureError {
  return failWith({ code: "RELKIT_START_STOP_TIMEOUT", message });
}

/** The last failed health request, when nothing answered it. */
function unanswered(error: CliAdapterError | undefined): readonly Failure[] {
  if (error === undefined) {
    return [];
  }

  const original = cliOriginalError(error);

  return [systemFailure(original) ?? causeOf(original, NOT_READY)];
}

/** Says how a process ended; the status of one that a signal ended is 128 and its number. */
function ending(exitCode: number): string {
  const [signal] =
    Object.entries(constants.signals).find(([, number]) => number === exitCode - 128) ?? [];

  return signal === undefined ? `exited with code ${exitCode}` : `was stopped by ${signal}`;
}

function printed(text: string | undefined): Pick<FailureInput, "output"> {
  return text === undefined ? {} : { output: { source: "your application", text } };
}
