/**
 * Orders what one invocation prints at its end: the failure or the stop line, then a cleanup
 * failure, then the outcome. Commands hand their failure over while they still run; it prints once
 * the progress line and every resource of the command are gone.
 */
import { canonicalJson } from "relkit/contracts";
import { createFailure, redactFailure, type Failure } from "relkit/diagnostics/failure";
import { printFailure } from "relkit/diagnostics/failure-printer";
import type { OutputForm } from "relkit/diagnostics/failure-printer";
import { cleanupFailure, cleanupRecord, unprintedIssues } from "./cli-cleanup-presentation.js";
import { recordOf, toFailure, withStack } from "./cli-failure.js";
import { halfDone, outcomeOf } from "./cli-outcome.js";
import { createReporter, failureLines, reporterOf } from "./cli-reporter.js";
import { isStopSignal, STOPPED_LINE, type ClosingLineTracker } from "./cli-stop-line.js";
import { isUncaught } from "./invocation-signals.js";
import { projectRootOf } from "./project-root-option.js";
import { projectError } from "./supervisor/project-error.js";
import type { CliFailure, CliReporter } from "./main-support-types.js";
import type { CleanupIssue } from "./services/cleanup.types.js";

/** What an invocation prints with. */
export interface PresentationOptions {
  readonly closing: ClosingLineTracker;
  readonly form: OutputForm;
  readonly command: string | undefined;
  readonly args?: readonly string[];
}

/** How the command settled: its exit status, or what it threw. */
export type CommandSettled =
  { readonly exitCode: number } | { readonly thrown: unknown; readonly exitCode?: undefined };

/** The printed side of one invocation. */
export interface InvocationPresentation {
  readonly reporter: CliReporter;
  /** Keeps the failures of the cleanup until the command's own failure is printed. */
  readonly cleanup: (evidence: readonly CleanupIssue[]) => void;
  /** Prints the end of the invocation. @returns Its exit status. */
  readonly settle: (settled: CommandSettled, signal: AbortSignal) => number;
}

/** These commands change the database or the source, so a result waits until all is released. */
const HELD_RESULTS: ReadonlySet<string | undefined> = new Set(["db", "migrate"]);

/**
 * Creates the presentation of one invocation.
 * @param options - Sinks, form and command.
 * @returns The reporter for the command and the function that ends the invocation.
 */
export function invocationPresentation(options: PresentationOptions): InvocationPresentation {
  const { closing, form, command, args = [] } = options;
  const { io } = closing;
  const direct = createReporter(form.json, io, { form, command });
  let result: (() => void) | undefined;
  let held: Failure | undefined;
  let published = false;
  let evidence: readonly CleanupIssue[] = [];

  const publish: CliReporter["output"] = (value, human) => {
    direct.output(value, human);
    published = true;
  };
  // `jobs runs watch --json` writes one document per event, so its failure is one more of them.
  const streamed = command === "jobs" && args.includes("watch");
  const print = (record: Failure) => {
    // A worker or a driver chose some of these words, so they may quote a password.
    const failure = redactFailure(record);
    // A result went out before the failure: standard output keeps its one document.
    if (form.json && published && !streamed) {
      io.stderr(printFailure(failure, form, command).lines.join("\n"));
    } else if (form.json) direct.failure(failure);
    else failureLines(failure, form, command).forEach((line) => io.stderr(line));
  };
  const printEnd = (failure: Failure | undefined, ending: string | undefined) => {
    const outcome = failure?.outcome ?? ending;
    const last = outcome === undefined ? {} : { outcome };
    // The outcome is the last line, so it follows the cleanup failures when there are any.
    if (failure !== undefined) {
      const { outcome: _, ...open } = failure;
      print(evidence.length === 0 ? { ...open, ...last } : open);
    }
    if (evidence.length > 0) {
      if (form.json) io.stderr(canonicalJson(cleanupRecord(evidence)));
      else print({ ...cleanupFailure(evidence), ...last });
    } else if (failure === undefined && outcome !== undefined && form.terminal && !form.json) {
      ["", `  ${outcome}`].forEach((line) => io.stderr(line));
    }
  };
  const stop = (failure: CliFailure) => {
    const note = halfDone(command, args);
    if (form.json) {
      printEnd(
        { ...recordOf(failure), ...(note === undefined ? {} : { suggestion: note }) },
        undefined,
      );
    } else {
      if (!closing.closed()) io.stderr(STOPPED_LINE);
      if (note !== undefined) io.stderr(note);
      printEnd(undefined, undefined);
    }

    return failure.exitCode;
  };
  const fail = (thrown: unknown, failure: CliFailure, known?: Failure) => {
    const { exitCode } = failure;
    const last = known ?? recordOf(failure);
    // The command had reported its failure when something else ended it, such as its cleanup.
    const record =
      held === undefined
        ? last
        : createFailure({ ...held, causes: [...(held.causes ?? []), last] });
    const outcome = outcomeOf({ command, exitCode, reported: false });
    printEnd(form.verbose ? withStack(record, thrown) : record, outcome);

    return exitCode;
  };

  return {
    reporter: reporterOf({
      output: (value, human) => {
        if (HELD_RESULTS.has(command)) result = () => publish(value, human);
        else publish(value, human);
      },
      failure: (failure) => {
        held = failure;
      },
    }),
    cleanup: (issues) => {
      evidence = unprintedIssues(issues);
    },
    settle: (settled, signal) => {
      const failed = settled.exitCode !== 0;
      const thrown = settled.exitCode === undefined ? settled.thrown : undefined;
      const ended =
        settled.exitCode === undefined || signal.aborted ? toFailure(thrown, signal) : undefined;
      // What the command finished stays true, however it ended.
      result?.();
      if (ended !== undefined && isUncaught(ended)) {
        return fail(
          ended.cause,
          ended,
          projectError(ended.cause, projectRootOf(args, process.cwd())),
        );
      } else if (ended !== undefined && failed && isStopSignal(ended)) {
        return stop(ended);
      } else if (settled.exitCode === undefined) {
        return fail(settled.thrown, toFailure(settled.thrown, signal));
      }

      const { exitCode } = settled;
      const reported = held === undefined;
      printEnd(held, failed ? outcomeOf({ command, exitCode, reported }) : undefined);

      return exitCode;
    },
  };
}
