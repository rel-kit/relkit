/**
 * Keeps the end of what a started server prints, so that a server that stops can be explained. The
 * lines are read only after a failure: a server prints one for each request.
 */
import type { Failure } from "relkit/diagnostics/failure";
import { isCleanupRecord, loggedFailure, readableLine } from "./logged-failure.js";

/** Characters kept from the end of the output. */
const MAX_KEPT = 64 * 1024;

/** Lines shown again when the terminal already has them. */
const REPEATED_LINES = 20;

/** Characters shown of one line: a runtime prints the minified line of the server that threw. */
const LONGEST_LINE = 400;

/** The end of a server's output. */
export interface ServerOutput {
  /** Whether the lines were passed on as they came. */
  readonly shown: boolean;
  readonly lines: string[];
  length: number;
}

/**
 * Creates the store of one server.
 * @param shown - Whether the caller prints each line as it comes.
 * @returns An empty store.
 */
export function createServerOutput(shown: boolean): ServerOutput {
  return { shown, lines: [], length: 0 };
}

/**
 * Keeps a line, and drops the oldest ones over the limit.
 * @param output - The server's store.
 * @param line - One line without its newline.
 */
export function keepServerLine(output: ServerOutput, line: string): void {
  const kept = line.slice(0, MAX_KEPT);
  output.lines.push(kept);
  output.length += lineLength(kept);
  while (output.length > MAX_KEPT) {
    output.length -= lineLength(output.lines.shift() ?? "");
  }
}

/**
 * Reads the failures the server logged.
 * @param output - The server's store.
 * @returns Each failure once, in the order the server logged them.
 */
export function loggedFailures(output: ServerOutput): readonly Failure[] {
  const failures = output.lines
    .map((line) => loggedFailure(line))
    .filter((failure) => failure !== undefined);

  return [...new Map(failures.map((failure) => [failureKey(failure), failure])).values()];
}

/**
 * Reads the failure that stopped the server.
 * @param output - The server's store.
 * @returns The last logged failure. One of the cleanup after it is not the reason, unless it is all
 *   the server logged.
 */
export function stoppingFailure(output: ServerOutput): Failure | undefined {
  const reasons = output.lines
    .filter((line) => !isCleanupRecord(line))
    .map((line) => loggedFailure(line))
    .filter((failure) => failure !== undefined);

  return reasons.at(-1) ?? loggedFailures(output).at(-1);
}

/**
 * Reads the end of the output for a failure.
 * @param output - The server's store.
 * @param reported - Failures the reader sees in another place, whose log records are left out.
 * @returns The text, or undefined when nothing is left.
 */
export function serverOutputTail(
  output: ServerOutput,
  reported: readonly Failure[] = [],
): string | undefined {
  const keys = new Set(reported.map((failure) => failureKey(failure)));
  const text = output.lines
    .filter((line) => {
      const failure = loggedFailure(line);

      return failure === undefined || !keys.has(failureKey(failure));
    })
    .slice(output.shown ? -REPEATED_LINES : 0)
    .map((line) => shortened(readableLine(line)))
    .join("\n")
    .trim();

  return text === "" ? undefined : text;
}

/** An empty line counts too, or a server that prints many would fill the memory. */
function lineLength(line: string): number {
  return line.length + 1;
}

function shortened(line: string): string {
  return line.length > LONGEST_LINE ? `${line.slice(0, LONGEST_LINE)}…` : line;
}

function failureKey({ code, message }: Failure): string {
  return `${code} ${message}`;
}
