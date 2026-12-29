/** Owns one native CLI invocation, its cancellation signals, presentation and scoped cleanup. */
import { Effect, Layer } from "effect";
import { runCliEffect } from "./cli-runtime.js";
import { interactionLayer } from "./cli-interaction.service.js";
import { fileSystemLayer } from "./services/filesystem.service.js";
import { runCliProgram } from "./main-effect.js";
import { isStopSignal, STOPPED_LINE, trackClosingLine } from "./cli-stop-line.js";
import { isJsonMode } from "./cli-effect-runtime.js";
import { CliTimings } from "./timings/timings.service.js";
import { parserTimingsArguments } from "./timings/timings-process.js";
import { invocationRecorder, presentTimingsAtExit } from "./timings/timings-present.js";
import { checkStageVariable } from "./check-stage-variable.js";
import { failureReport, failureReportLines } from "./failure-report.js";
import {
  createReporter,
  installSignals,
  toFailure,
  type CliIo,
  type CliRuntime,
  type CliReporter,
} from "./main-support.js";

export * from "./cli-help-model.js";
export * from "./main-support.js";

/**
 * Executes one invocation with one service graph and scoped resources.
 * @param argv - Existing command arguments, defaulting to the native process.
 * @param runtime - Optional presentation, generator and cancellation injection.
 * @returns The established CLI exit status after cleanup and log draining.
 */
export async function runCli(
  argv: readonly string[] = process.argv.slice(2),
  runtime: CliRuntime = {},
): Promise<number> {
  const closing = trackClosingLine(runtime.io ?? processIo);
  const io = closing.io;
  const json = isJsonMode(argv);
  // Read before the check consumes the variable: a preparing stage hands its timings on.
  const stage = checkStageVariable();
  const timings = invocationRecorder(argv);
  const migration = argv.find((argument) => !argument.startsWith("-")) === "migrate";
  const database = argv.find((argument) => !argument.startsWith("-")) === "db";
  const reporter = createReporter(json, io);
  let publish: (() => void) | undefined;
  const commandReporter: CliReporter =
    migration || database
      ? {
          output: (value, human) => {
            publish = () => reporter.output(value, human);
          },
          error: (code, message) => {
            publish = () => reporter.error(code, message);
          },
        }
      : reporter;
  const controller = new AbortController();
  const signal = runtime.signal
    ? AbortSignal.any([runtime.signal, controller.signal])
    : controller.signal;
  const removeSignals =
    runtime.installSignalHandlers === false ? () => undefined : installSignals(controller);
  try {
    if (signal.aborted) throw signal.reason;
    const code = await runCliEffect(
      runCliProgram(parserTimingsArguments(argv), runtime, commandReporter, io, json, signal).pipe(
        Effect.provideService(CliTimings, timings),
      ),
      Layer.merge(fileSystemLayer, interactionLayer),
      signal,
      { json, io: (migration || database) && json ? { stdout: io.stderr, stderr: io.stderr } : io },
    );
    publish?.();
    return code;
  } catch (error) {
    const failure = toFailure(error, signal);
    // A stop on Ctrl+C or SIGTERM is not an error: one closing line, the established exit status.
    if (!json && !migration && !database && isStopSignal(failure)) {
      if (!closing.closed()) io.stderr(STOPPED_LINE);
      return failure.exitCode;
    }
    const report = json ? undefined : failureReport(failure);
    if (report !== undefined) {
      const columns = (runtime.io === undefined ? process.stderr.columns : undefined) ?? 80;
      for (const line of failureReportLines(report, columns)) io.stderr(line);
      return failure.exitCode;
    }
    reporter.error(
      failure.code,
      database
        ? "Database migration stopped without success. Inspect configuration and SQL; rollback is not guaranteed."
        : migration
          ? "Migration stopped without reporting successful publication; check the migration records in .relkit/migrations."
          : failure.message,
    );
    return (migration || database) && signal.aborted ? 130 : failure.exitCode;
  } finally {
    removeSignals();
    // `relkit dev` printed at readiness; check and build print here, after their result.
    if (timings !== undefined) presentTimingsAtExit({ recorder: timings, write: io.stderr, stage });
  }
}

/**
 * Runs the native process entry point using the same invocation owner.
 * @param argv - Optional original command arguments.
 * @returns The established CLI exit status after cleanup.
 */
export function main(argv: readonly string[] = process.argv.slice(2)): Promise<number> {
  return runCli(argv);
}

const processIo: CliIo = Object.freeze({
  stdout: (line: string) => process.stdout.write(`${line}\n`),
  stderr: (line: string) => process.stderr.write(`${line}\n`),
});
if (import.meta.main) process.exitCode = await main();
