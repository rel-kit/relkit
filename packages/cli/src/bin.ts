#!/usr/bin/env node
/**
 * Native argv/signal edge: loads the CLI, which selects the owning Effect command.
 * Each command owns its service graph and physical cleanup; this edge awaits that
 * lifetime and removes only its native signal listeners.
 */
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkStageVariable } from "./check-stage-variable.js";
import {
  EdgeError,
  installEdgeHandlers,
  markCommandEnded,
  reportEdgeFailure,
} from "./edge-failure.js";
import { stageHandsOn } from "./timings/timings-stage-files.js";
import {
  abortInvocation,
  installInvocationSignals,
  installUncaughtHandlers,
  isUncaught,
} from "./invocation-signals.js";
import { runCheck, shouldStageCheck } from "./check-stages.js";
import { CHECK_STAGE_VARIABLE } from "./check-stages.types.js";
import { handOffToBun, shouldHandOffToBun } from "./runtime/bun-handoff.js";
import { takeTimingsOrigin } from "./timings/timings-process.js";
import { projectRootOf } from "./project-root-option.js";
import { startsDevServer } from "./cli-command-word.js";

/** Set by the first error nothing caught: what it left open must not keep the process alive. */
let crashed = false;

/** Removes the handler that covers the time outside a command, while a command has its own. */
let releaseEdge: (() => void) | undefined;

function guardEdge(args: readonly string[]): void {
  releaseEdge = installEdgeHandlers((error) => reportEdgeFailure(error, args));
}

/**
 * Runs one executable invocation and removes its temporary native signal handlers.
 * @param args - Literal CLI arguments, defaulting to the native argv.
 * @returns Existing command or signal-specific exit status.
 */
export async function run(args: readonly string[] = process.argv.slice(2)): Promise<number> {
  const controller = new AbortController();
  const { signal } = controller;
  const guarded = releaseEdge !== undefined;
  releaseEdge?.();
  const removeSignals = installInvocationSignals(controller);
  const removeUncaught = installUncaughtHandlers(controller, (error) => {
    void reportEdgeFailure(error, args).finally(() => process.exit(1));
  });
  stopInterruptedStage(controller);
  try {
    return await selectedCommand(args, signal);
  } catch (error) {
    if (isUncaught(signal.reason)) {
      return reportEdgeFailure(signal.reason.cause, args);
    } else if (
      signal.reason instanceof Error &&
      "exitCode" in signal.reason &&
      typeof signal.reason.exitCode === "number"
    ) {
      return signal.reason.exitCode;
    }

    throw error;
  } finally {
    crashed ||= isUncaught(signal.reason);
    removeSignals();
    removeUncaught();
    if (guarded) guardEdge(args);
  }
}

/** Reports a check that was interrupted while its compiler ran, as any interrupted command is. */
function stopInterruptedStage(controller: AbortController): void {
  const stage = checkStageVariable()?.name ?? "";
  if (stage.startsWith("stopped-SIG")) abortInvocation(controller, stage.slice("stopped-".length));
}

/**
 * Loads the CLI parser and runs the selected command.
 * @param args - Literal native invocation arguments.
 * @param signal - Existing invocation-owned cancellation.
 * @returns Established exit status after the selected command's lifetime joins.
 */
async function selectedCommand(args: readonly string[], signal: AbortSignal): Promise<number> {
  const { runCli } = await import("./main.js").catch((error: unknown) => {
    throw new EdgeError(
      "RELKIT_CLI_START_FAILED",
      "A module of the RelKit CLI could not be loaded.",
      error,
    );
  });
  return runCli(args, { signal, installSignalHandlers: false });
}

/**
 * Starts the server process of `relkit dev` before the CLI itself loads (design D9); the command
 * starts it too when the CLI runs another way, and the first start wins. The module is loaded
 * before the CLI: it waits for the runtime adapter, and an import of a module still waiting can
 * see it half-initialized from the command's own import.
 * @param args - Literal CLI arguments.
 * @returns Completion once the process is spawned or skipped.
 */
async function startDevServerEarly(args: readonly string[]): Promise<void> {
  if (!startsDevServer(args)) return;
  try {
    const prewarm = await import("./supervisor/candidate-prewarm.js");
    prewarm.startServerPrewarm(projectRootOf(args, process.cwd()));
  } catch {
    // The command starts it, or starts its server the ordinary way.
  }
}

// Node 22 has no `import.meta.main`; compare the entry script with this module instead.
const main =
  import.meta.main ??
  (process.argv[1] !== undefined &&
    realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)));
if (main) {
  const args = process.argv.slice(2);
  // Covers what runs outside a command: the stages of a check, and what is left after the end.
  guardEdge(args);
  const stage = checkStageVariable();
  const status = await execute(args).catch((error: unknown) => reportEdgeFailure(error, args));
  // A first step that hands a check on has printed nothing: its late error is the result.
  if (stage?.name !== "prepare" || !stageHandsOn(stage.directory)) {
    markCommandEnded();
  }

  process.exitCode = status;
  if (crashed) {
    await new Promise<void>((done) => process.stdout.write("", () => done()));
    process.exit(status);
  }
}

/**
 * Runs one command line in the process that suits it.
 * @param args - Literal CLI arguments.
 * @returns Exit status of the command.
 */
async function execute(args: readonly string[]): Promise<number> {
  // With --timings, the processes this one starts for the command measure from its start.
  takeTimingsOrigin(args);
  const entry = fileURLToPath(import.meta.url);
  const handedOff = shouldHandOffToBun() ? await handOffToBun(entry, args) : undefined;
  if (handedOff !== undefined) {
    return handedOff;
  } else if (shouldStageCheck(args)) {
    return runCheck({
      entry,
      args,
      here: async (stage) => {
        // The check's stages read their place from this variable, as a stage process does.
        process.env[CHECK_STAGE_VARIABLE] = stage;

        return runHere();
      },
    });
  } else {
    await startDevServerEarly(args);

    return runHere();
  }
}

/**
 * Runs the CLI in this process.
 * @returns Exit status of the invocation.
 */
async function runHere(): Promise<number> {
  // On Node the CLI imports `relkit.config.ts` itself, so it registers the TypeScript hooks.
  if (typeof process.versions.bun !== "string")
    await import("./runtime/node/typescript-register.js");
  return run();
}
