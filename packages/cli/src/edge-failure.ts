/**
 * Prints a failure of the executable itself: before the CLI loads, between the stages of a check,
 * or after a command ended. It loads the printer only then, and neither Effect nor a command.
 */
import type { FailureInput } from "relkit/diagnostics/failure";
import { commandWord } from "./cli-command-word.js";
import { outcomeOf } from "./cli-outcome.js";
import { projectRootOf } from "./project-root-option.js";

/** Whether the command of this process has ended and printed what it had to say. */
let ended = false;

/** Marks the command as ended: a later error neither undoes its result nor adds a second one. */
export function markCommandEnded(): void {
  ended = true;
}

/** A failure this process can name, although its own command never ran. */
export class EdgeError extends Error {
  /**
   * @param code - The code of the step that failed.
   * @param message - What could not be done, in one sentence.
   * @param cause - What was thrown.
   * @param fix - The next step, when the one of the cause does not fit this step.
   */
  constructor(
    readonly code: string,
    message: string,
    cause: unknown,
    readonly fix?: string,
  ) {
    super(message, { cause });
    this.name = "EdgeError";
  }
}

/**
 * Runs a step of the executable and names it when it fails.
 * @typeParam Value - The result of the step.
 * @param code - The code of the step.
 * @param message - What could not be done.
 * @param work - The step.
 * @param fix - The next step, when the one of the cause does not fit this step.
 * @returns Its result.
 */
export function edgeStep<Value>(
  code: string,
  message: string,
  work: () => Value,
  fix?: string,
): Value {
  try {
    return work();
  } catch (error) {
    throw new EdgeError(code, message, error, fix);
  }
}

/**
 * Prints one record in the form of the command line.
 * @param input - The record.
 * @param args - Literal CLI arguments.
 */
export async function printEdge(input: FailureInput, args: readonly string[]): Promise<void> {
  const [{ createFailure }, { outputForm, printFailure }] = await Promise.all([
    import("relkit/diagnostics/failure"),
    import("relkit/diagnostics/failure-printer"),
  ]);
  const form = outputForm(args, { stream: process.stderr, environment: process.env });
  // A warning never takes the place of the one result document.
  const command = commandWord(args);
  const warning = input.severity === "warning";
  const outcome = outcomeOf({ command, exitCode: 1, reported: false });
  const { stream, lines } = printFailure(
    createFailure(warning || ended ? input : { outcome, ...input }),
    warning ? { ...form, json: false } : form,
    command,
  );
  // Standard output keeps its one result document.
  process[ended ? "stderr" : stream].write(`${lines.join("\n")}\n`);
}

/**
 * Reads what was thrown outside the CLI's own path.
 * @param error - The thrown value.
 * @param args - Literal CLI arguments; `--verbose` adds the stack.
 * @returns The record.
 */
async function edgeRecord(error: unknown, args: readonly string[]): Promise<FailureInput> {
  const { isFlagOn } = await import("relkit/diagnostics/failure-printer");
  const verbose = isFlagOn(args, "verbose");
  const { causeOf, failureOf, systemFailure } = await import("relkit/diagnostics/failure");
  const read = (value: unknown, code: string) =>
    failureOf(value) ?? systemFailure(value) ?? causeOf(value, code);
  const stack = verbose && error instanceof Error ? error.stack : undefined;
  const output = stack === undefined ? {} : { output: { source: "RelKit", text: stack } };
  if (!(error instanceof EdgeError)) {
    const { projectError } = await import("./supervisor/project-error.js");
    const ofProject = projectError(error, projectRootOf(args, process.cwd()));
    if (ofProject !== undefined) {
      return { ...ofProject, ...output };
    }

    return { ...read(error, "RELKIT_INTERNAL_ERROR"), ...output };
  }

  const { code, message, fix } = error;
  const cause = read(error.cause, code);

  return {
    code,
    message,
    causes: [fix === undefined ? cause : { ...cause, fix: { text: fix } }],
    ...output,
  };
}

/**
 * Prints a failure in the form of the command line.
 * @param error - What was thrown.
 * @param args - Literal CLI arguments.
 * @returns The exit status.
 */
export async function reportEdgeFailure(error: unknown, args: readonly string[]): Promise<number> {
  try {
    await printEdge(await edgeRecord(error, args), args);
  } catch {
    // The printer is a module too: a broken install may miss it.
    const code = error instanceof EdgeError ? error.code : "RELKIT_CLI_START_FAILED";
    process.stderr.write(`${code}: ${error instanceof Error ? error.message : String(error)}\n`);
  }

  return 1;
}

/**
 * Reports an error nothing caught and ends the process with status 1, without a raw stack.
 * @param report - Prints the error; the default suits a process with no command line of its own.
 * @returns A function that removes the handler, for a process that goes on to run the application.
 */
export function installEdgeHandlers(
  report: (error: unknown) => Promise<unknown> = (error) => reportEdgeFailure(error, []),
): () => void {
  let reported = false;
  const handler = (error: unknown) => {
    if (reported) {
      return;
    }

    reported = true;
    void report(error).finally(() => process.exit(1));
  };
  process.on("uncaughtException", handler);
  process.on("unhandledRejection", handler);

  return () => {
    process.off("uncaughtException", handler);
    process.off("unhandledRejection", handler);
  };
}

/**
 * Installs the handler of a process that imports the project's files. The error is the project's,
 * so its stack prints: that names the file.
 * @returns A function that removes the handler.
 */
export function installProjectHandlers(): () => void {
  return installEdgeHandlers((error) =>
    reportEdgeFailure(
      new EdgeError("RELKIT_EVALUATOR_UNCAUGHT", "A project file raised an error.", error),
      ["--verbose"],
    ),
  );
}
