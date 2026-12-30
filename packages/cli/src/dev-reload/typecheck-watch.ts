/**
 * Runs the project's type checker as a parallel watch process for the length of a
 * `relkit dev` session. Reloads never wait for it: the warm check skips type-checking, and
 * this process reports each finished pass through the session log, which the terminal
 * prints and the Inspector receives as a log record (`dev.typecheck.failed` with the
 * diagnostics and their source locations, or `dev.typecheck.passed`). It runs the same
 * project compiler as `relkit check` (`tsgo` when installed, else the `typescript` package's
 * `tsc`, 5.9 or 7), and reports
 * `dev.typecheck.unavailable` when neither or no `tsconfig.json` is present. It runs at a
 * lower scheduling priority than the reload path, and it is paused from the moment a save is
 * admitted until that save's reload is served or has failed (`typecheck-gate.ts`), so its check
 * of the save starts after the reload. The Scope that acquired it stops the process
 * and everything it started (the project's native compiler runs behind a JavaScript launcher
 * that does not forward signals), and releases the output reader; see `watch-process.ts`.
 * A file saved while the checker's first pass runs may never be checked, so that pass is not
 * reported. A file saved again after it is checked by the running checker's next pass; for the
 * others the checker is started again, but only once no pass has run for a quiet interval, so
 * that its cold pass never competes with the reloads of the first saves; see `typecheck-stale.ts`.
 */
import { existsSync } from "node:fs";
import { setPriority } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { cleanupEffect } from "../services/cleanup.service.js";
import { cliTry } from "../cli-errors.js";
import { reportPass } from "./typecheck-pass.js";
import { textTail } from "../compiler/discovery/evaluator-output-tail.js";
import { readErrors, reportStopped } from "./typecheck-stopped.js";
import { parseTypecheckLine } from "./typecheck-output.js";
import type { DevLog } from "../commands/dev.types.js";
import type { TypecheckDiagnostic } from "./typecheck-output.types.js";
import { projectCompilerCommand } from "../compiler/typescript-compiler.js";
import { incrementalTypecheckArguments } from "../compiler/typescript-incremental.js";
import { filesSavedSince, savedOnlyBefore } from "./typecheck-stale.js";
import {
  pauseWatchProcess,
  spawnWatchProcess,
  stopWatchProcess,
  watchRunning as running,
} from "./watch-process.js";
import type { TypecheckWatchOptions } from "./typecheck-gate.types.js";

/** Times the checker is started again because a file was saved during its first pass. */
const STALE_RESTARTS = 2;
/** Time without a running pass after which the files saved only during the first pass are checked. */
const STALE_RECHECK_QUIET_MS = 2_000;

/**
 * Starts the watch process in the caller's Scope.
 * @param projectRoot - Application root containing `tsconfig.json`.
 * @param log - Session log, shared with the terminal and the Inspector.
 * @param options - The gate that holds the checker while a save is reloaded (without one it
 *   always runs), and a call made once when the first pass ended or no checker can run.
 * @returns Acquisition; Scope release stops the process.
 */
export const acquireTypecheckWatch = Effect.fn("Dev.typecheckWatch")(function* (
  projectRoot: string,
  log: DevLog,
  options: TypecheckWatchOptions = {},
) {
  const command = typecheckCommand(projectRoot);
  if (command === undefined) {
    log({ level: "warn", event: "dev.typecheck.unavailable", fields: { projectRoot } });
    options.onFirstPass?.();
    return;
  }
  yield* Effect.acquireRelease(
    cliTry("dev.typecheck.spawn", () => startWatch(projectRoot, command, log, options)),
    (watch) =>
      cleanupEffect(
        "dev.typecheck.stop",
        Effect.promise(() => watch.stop()),
      ),
  );
});

/**
 * Chooses the project's checker binary.
 * @param projectRoot - Application root.
 * @returns Command line, or undefined when no checker or config exists.
 */
export function typecheckCommand(projectRoot: string): readonly string[] | undefined {
  const config = join(projectRoot, "tsconfig.json");
  if (!existsSync(config)) return undefined;
  const compiler = projectCompilerCommand(projectRoot);
  if (compiler === undefined) return undefined;
  return [
    ...compiler,
    "--watch",
    "--noEmit",
    // A restart starts from the last session's state instead of a cold pass (design D10).
    ...incrementalTypecheckArguments({ projectRoot, configPath: config, name: "dev" }),
    "--pretty",
    "false",
    "--preserveWatchOutput",
    "-p",
    config,
  ];
}

/**
 * Spawns the checker and reports each completed pass.
 * @param projectRoot - Working directory.
 * @param command - Checker command line.
 * @param log - Session log.
 * @param options - Gate and first-pass call.
 * @returns A stop for the checker that is running when it is called.
 */
function startWatch(
  projectRoot: string,
  command: readonly string[],
  log: DevLog,
  { gate, onFirstPass }: TypecheckWatchOptions,
) {
  let restarts = 0;
  let firstPass = onFirstPass;
  let stopped = false;
  // Called once: at the first finished pass, or when a checker ends before one.
  const settle = () => {
    firstPass?.();
    firstPass = undefined;
  };
  let recheck: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    const startedAt = Date.now();
    const watch = spawnWatchProcess(command, {
      cwd: projectRoot,
      stdin: "ignore",
      stderr: "pipe",
      env: { ...process.env, NO_COLOR: "1" },
    });
    yieldToReloads(watch.child.pid);
    // A checker that exited, or was replaced or stopped, is no longer signalled.
    const detach = gate?.attach((paused) => {
      if (running(watch)) pauseWatchProcess(watch, paused);
    });
    void watch.child.exited.then(detach, detach).finally(settle);
    const tail = textTail();
    const errors = readErrors(watch.child.stderr, tail);
    let replaced = false;
    let first = true;
    let pass: TypecheckDiagnostic[] = [];
    let buffer = "";
    // Files saved during the first pass, and when that pass ended and the checker watched them.
    let stale: readonly string[] = [];
    let watchedAt = 0;
    const scheduleRecheck = () => {
      clearTimeout(recheck);
      recheck = setTimeout(() => {
        recheck = undefined;
        const unchecked = savedOnlyBefore(stale, watchedAt);
        stale = [];
        if (unchecked.length === 0 || stopped) return;
        restarts += 1;
        replaced = true;
        void stopWatchProcess(watch).then(() => {
          if (!stopped) current = run();
        });
      }, STALE_RECHECK_QUIET_MS);
      recheck.unref?.();
    };
    const decoder = new TextDecoder();
    const output = (async () => {
      for (;;) {
        const { done, value } = await watch.reader.read();
        if (done || value === undefined) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          const parsed = parseTypecheckLine(line, projectRoot);
          // What it says outside of a pass explains an exit, such as an unknown option.
          const global = parsed.kind === "diagnostic" && parsed.diagnostic.file === undefined;
          if (parsed.kind === "other" || global) tail.add(`${line}\n`);
          if (parsed.kind === "diagnostic") pass.push(parsed.diagnostic);
          if (parsed.kind === "started") {
            pass = [];
            // A pass is running: the quiet interval starts again when it ends.
            clearTimeout(recheck);
          }
          if (parsed.kind !== "finished") continue;
          tail.clear();
          // The first pass read the project before the checker watched it.
          const saved =
            first && restarts < STALE_RESTARTS ? filesSavedSince(projectRoot, startedAt) : [];
          first = false;
          settle();
          if (saved.length > 0) {
            stale = saved;
            watchedAt = Date.now();
          }
          if (stale.length > 0) scheduleRecheck();
          if (saved.length === 0) reportPass(log, pass, parsed.errors);
          pass = [];
        }
      }
      tail.add(buffer);
    })()
      .catch(() => undefined)
      .finally(settle);
    void watch.child.exited.then(async (exitCode) => {
      await Promise.all([errors, output]);
      if (!stopped && !replaced) reportStopped(log, exitCode, tail);
    });
    return watch;
  };
  let current = run();
  // A CLI that exits without releasing its Scope must not leave a paused checker behind.
  const resume = () => {
    if (running(current)) pauseWatchProcess(current, false);
  };
  process.once("exit", resume);
  return {
    stop: async (): Promise<void> => {
      stopped = true;
      clearTimeout(recheck);
      process.removeListener("exit", resume);
      await stopWatchProcess(current);
    },
  };
}

/**
 * Lowers the checker's scheduling priority. A save starts a type-check pass and a reload at
 * the same time; the checker re-checks the whole project on every core it can get, and the
 * reload, which never waits for types, would otherwise compete with it for the CPU.
 * @param pid - Checker process ID.
 */
function yieldToReloads(pid: number | undefined): void {
  if (pid === undefined) return;
  try {
    setPriority(pid, 10);
  } catch {
    // A platform that refuses keeps the default priority.
  }
}
