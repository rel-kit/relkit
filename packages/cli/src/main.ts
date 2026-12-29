/** Owns one native CLI invocation, its cancellation signals, presentation and scoped cleanup. */
import { Effect, Layer } from "effect";
import { runCliEffect } from "./cli-runtime.js";
import { interactionLayer } from "./cli-interaction.service.js";
import { fileSystemLayer } from "./services/filesystem.service.js";
import { runCliProgram } from "./main-effect.js";
import { commandWord } from "./cli-command-word.js";
import { invocationPresentation } from "./cli-presentation.js";
import { invocationForm } from "./cli-reporter.js";
import { trackClosingLine } from "./cli-stop-line.js";
import { CliTimings } from "./timings/timings.service.js";
import { parserTimingsArguments } from "./timings/timings-process.js";
import { invocationRecorder, presentTimingsAtExit } from "./timings/timings-present.js";
import { checkStageVariable } from "./check-stage-variable.js";
import { installSignals, type CliIo, type CliRuntime } from "./main-support.js";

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
  const { io } = closing;
  const form = invocationForm(argv, runtime);
  // Read before the check consumes the variable: a preparing stage hands its timings on.
  const stage = checkStageVariable();
  const timings = invocationRecorder(argv);
  const presentation = invocationPresentation({
    closing,
    form,
    command: commandWord(argv),
    args: argv,
  });
  const controller = new AbortController();
  const signal = runtime.signal
    ? AbortSignal.any([runtime.signal, controller.signal])
    : controller.signal;
  const removeSignals =
    runtime.installSignalHandlers === false ? () => undefined : installSignals(controller);
  try {
    if (signal.aborted) throw signal.reason;
    const exitCode = await runCliEffect(
      runCliProgram(
        parserTimingsArguments(argv),
        runtime,
        presentation.reporter,
        io,
        form.json,
        signal,
      ).pipe(Effect.provideService(CliTimings, timings)),
      Layer.merge(fileSystemLayer, interactionLayer),
      signal,
      presentation.cleanup,
    );
    return presentation.settle({ exitCode }, signal);
  } catch (thrown) {
    return presentation.settle({ thrown }, signal);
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
