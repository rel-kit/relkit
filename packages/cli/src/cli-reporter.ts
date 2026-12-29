/** Writes results and failures to the invocation's streams, in the form the invocation chose. */
import { canonicalJson } from "relkit/contracts";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import {
  failureJson,
  outputForm,
  plainLines,
  terminalLines,
  type OutputForm,
  type OutputTarget,
} from "relkit/diagnostics/failure-printer";
import type { CliIo, CliReporter, CliRuntime } from "./main-support-types.js";

/** What a reporter prints with. */
export interface ReporterOptions {
  readonly form?: OutputForm;
  /** The command that runs, which decides whether a catalog fix applies. */
  readonly command?: string | undefined;
}

const PIPED: OutputForm = {
  json: false,
  terminal: false,
  verbose: false,
  color: false,
  columns: 80,
};

/**
 * Reads how an invocation prints. Injected sinks are read like a pipe unless the caller says more.
 * @param argv - Literal CLI arguments.
 * @param runtime - Invocation injections.
 * @param output - The stream the text goes to: the error stream, or the output of a list of findings.
 * @returns The form of what the invocation prints there.
 */
export function invocationForm(
  argv: readonly string[],
  runtime: CliRuntime,
  output: OutputTarget["stream"] = process.stderr,
): OutputForm {
  const ci = runtime.ci === undefined ? process.env["CI"] : runtime.ci ? "true" : undefined;
  const environment = { ...process.env, CI: ci };
  const stream = runtime.io === undefined ? output : {};

  return { ...outputForm(argv, { stream, environment }), ...runtime.form };
}

/**
 * Builds the existing result/error presentation policy.
 * @param json - Whether to serialize exactly one canonical result per call.
 * @param io - Caller-owned stdout/stderr sinks.
 * @param options - The form of the invocation and its command.
 * @returns A pure reporter preserving human and machine-readable contracts.
 */
export function createReporter(
  json: boolean,
  io: CliIo,
  options: ReporterOptions = {},
): CliReporter {
  const { form = PIPED, command } = options;
  const failure = (value: Failure) => {
    if (json) io.stdout(canonicalJson({ ok: false, error: failureJson(value, named(command)) }));
    else for (const line of failureLines(value, form, command)) io.stderr(line);
  };

  return {
    output: (value, human) =>
      io.stdout(
        json
          ? canonicalJson(value)
          : (human ?? (typeof value === "string" ? value : canonicalJson(value))),
      ),
    failure,
  };
}

/**
 * Lays a failure out as text.
 * @param failure - The failure.
 * @param form - Whether a terminal shows it, and how wide it is.
 * @param command - The command that failed.
 * @returns Lines to print.
 */
export function failureLines(
  failure: Failure,
  form: OutputForm,
  command?: string,
): readonly string[] {
  if (hasAdvice(failure.message)) {
    return errorLines(failure.code, failure.message);
  }

  const options = { ...form, ...named(command) };

  return form.terminal ? terminalLines(failure, options) : plainLines(failure, options);
}

/**
 * Formats a terminal failure as its code and message, then the next step and docs link.
 * @param code - Public failure code.
 * @param message - Public failure message.
 * @returns Lines to print; the docs line is left out when the message already links the page. A
 *   message that wraps another error's `next:` or `docs:` line keeps that one and gets no second.
 */
export function errorLines(code: string, message: string): readonly string[] {
  const [first = "", ...hints] = plainLines(createFailure({ code, message }));
  const docs = hints.find((line) => line.startsWith("  docs: "))?.slice("  docs: ".length);

  return [
    first,
    ...hints.filter((line) => {
      if (line.startsWith("  next: ")) {
        return !/^ {2}next: /mu.test(message);
      } else {
        return !/^ {2}docs: /mu.test(message) && (docs === undefined || !message.includes(docs));
      }
    }),
  ];
}

function hasAdvice(message: string): boolean {
  return /^ {2}(?:next|docs): |https:\/\/relkit\.dev\/docs\/errors\//mu.test(message);
}

function named(command: string | undefined): { readonly command?: string } {
  return command === undefined ? {} : { command };
}
