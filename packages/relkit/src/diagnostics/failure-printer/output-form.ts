/** Decides once how a process prints its failures, and prints one that way. */

import type { Failure } from "../failure/index.js";
import type { OutputForm, OutputTarget, PrintedFailure } from "./failure-printer.types.js";
import { failureJson, plainLines, terminalLines } from "./catalog-printer.js";

/**
 * Reads how an invocation prints: `--json`, `--verbose`, and whether its error stream is a terminal
 * that a person reads. Continuous integration is not one.
 * @param args - The arguments of the command line.
 * @param target - The error stream and the environment.
 * @returns The form every failure of the invocation takes.
 * @example outputForm(process.argv.slice(2), { stream: process.stderr, environment: process.env });
 */
export function outputForm(args: readonly string[], target: OutputTarget): OutputForm {
  const { stream, environment } = target;
  const terminal = stream.isTTY === true && !isSet(environment["CI"]);

  return {
    json: isFlagOn(args, "json"),
    verbose: isFlagOn(args, "verbose"),
    terminal,
    color: terminal && !isSet(environment["NO_COLOR"]) && !isFlagOn(args, "no-color"),
    // A pseudo-terminal nobody sized reports 0.
    columns: stream.columns || 80,
  };
}

/**
 * Prints a failure in the form of its invocation.
 * @param failure - The failure.
 * @param form - How the invocation prints.
 * @param command - The `relkit` command that failed, when one ran.
 * @returns The lines and the stream they belong to: JSON goes to stdout, text to stderr.
 */
export function printFailure(failure: Failure, form: OutputForm, command?: string): PrintedFailure {
  const { json, terminal, ...layout } = form;
  const options = command === undefined ? layout : { ...layout, command };

  // Without color or a mark, only the word tells a warning from an error.
  const severity = failure.severity !== "error";

  if (json) {
    return {
      stream: "stdout",
      lines: [JSON.stringify({ ok: false, error: failureJson(failure, options) })],
    };
  } else {
    return {
      stream: "stderr",
      lines: terminal
        ? terminalLines(failure, options)
        : plainLines(failure, { ...options, severity }),
    };
  }
}

/**
 * Reads a boolean flag the way the CLI parser does: the last one wins, and words after `--` are
 * operands.
 * @param args - The arguments of the command line.
 * @param name - The flag without its dashes.
 * @returns Whether it is on.
 */
export function isFlagOn(args: readonly string[], name: string): boolean {
  const end = args.indexOf("--");
  const last = (end < 0 ? args : args.slice(0, end))
    .filter((argument) => argument === `--${name}` || argument.startsWith(`--${name}=`))
    .at(-1);

  return last === `--${name}` || last === `--${name}=true`;
}

function isSet(value: string | undefined): boolean {
  return value !== undefined && value !== "";
}
