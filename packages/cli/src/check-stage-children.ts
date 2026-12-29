/**
 * The child processes of a staged `relkit check` and what its steps share: the stop signals
 * forwarded to the running child, the CLI stage and compiler spawns, the runs of the CLI in the
 * starter's own process and the stage times `--timings` reads. Only `node:` modules are imported:
 * the starter stays small until it runs the CLI itself.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, openSync, writeFileSync } from "node:fs";
import { constants } from "node:os";
import { join } from "node:path";
import {
  CHECK_STAGE_FILES,
  CHECK_STAGE_VARIABLE,
  type CheckRun,
  type CheckStageCompiler,
} from "./check-stages.types.js";
import { EdgeError } from "./edge-failure.js";
import {
  sinceOrigin,
  timingsFormatOf,
  timingsOriginEnvironment,
} from "./timings/timings-process.js";
import { recordStageTime } from "./timings/timings-stage-files.js";

const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/** What the steps of one check share. */
export interface StageContext {
  /** The arguments of the check. */
  readonly args: readonly string[];
  readonly directory: string;
  readonly file: (name: keyof typeof CHECK_STAGE_FILES) => string;
  /** The stop signal received so far, if any. */
  readonly stopped: () => NodeJS.Signals | undefined;
  /** Runs the CLI in this process as the named stage. */
  readonly here: (name: string) => Promise<number>;
  /** Runs the CLI in a child process as the named stage. */
  readonly stage: (name: string) => Promise<number>;
  /** Runs the compiler with its output in the stage directory. */
  readonly compile: (compiler: CheckStageCompiler) => Promise<number>;
  /** Runs a step, recording its time for `--timings`. */
  readonly timed: (name: string, work: () => Promise<number>) => Promise<number>;
}

/**
 * Owns the child processes of one check: the stop signals forwarded to the running child, the
 * CLI stage and compiler spawns, and the stage times `--timings` reads.
 * @param run - Entry, arguments and how to run the CLI here.
 * @param directory - Stage directory.
 * @returns The context and a function that removes the signal handlers.
 */
export function stageChildren(run: CheckRun, directory: string) {
  const { entry, args } = run;
  const file = (name: keyof typeof CHECK_STAGE_FILES) => join(directory, CHECK_STAGE_FILES[name]);
  let child: ChildProcess | undefined;
  let stopped: NodeJS.Signals | undefined;
  const handlers = STOP_SIGNALS.map((signal) => {
    const handler = () => {
      stopped ??= signal;
      child?.kill(signal);
    };
    process.on(signal, handler);
    return () => process.off(signal, handler);
  });
  // A process that ends without closing the check, as after an uncaught error, takes its child along.
  const orphan = () => void child?.kill();
  process.on("exit", orphan);
  const context: StageContext = {
    args,
    directory,
    file,
    stopped: () => stopped,
    here: (name) => run.here(`${name}:${directory}`),
    stage: (name) =>
      spawnStage({
        args: [...process.execArgv, entry, ...args],
        stdio: "inherit",
        environment: {
          ...timingsOriginEnvironment(),
          [CHECK_STAGE_VARIABLE]: `${name}:${directory}`,
        },
        onStart: (started) => (child = started),
      }),
    compile: (compiler) => compileStage(compiler, file, (started) => (child = started)),
    timed: timedStage(args, directory),
  };
  return {
    context,
    close: () => {
      process.off("exit", orphan);
      handlers.forEach((remove) => remove());
    },
  };
}

/** One child process of a check. */
interface Spawned {
  /** Arguments after the runtime's own executable. */
  readonly args: readonly string[];
  readonly cwd?: string;
  readonly stdio: "inherit" | readonly ["ignore", number, number];
  /** Variables added to this process's environment. */
  readonly environment: Readonly<Record<string, string>>;
  /** Receives the child as soon as it is spawned, so a stop signal reaches it. */
  readonly onStart: (child: ChildProcess) => void;
}

/**
 * Spawns one child on this process's runtime and waits for it.
 * @param command - Arguments, directory, output and environment.
 * @returns Its exit status; a signal counts as 128 plus its number.
 */
function spawnStage(command: Spawned): Promise<number> {
  const { args, cwd, stdio, environment } = command;
  return new Promise<number>((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      stdio: stdio === "inherit" ? stdio : [...stdio],
      env: { ...process.env, ...environment },
      ...(cwd === undefined ? {} : { cwd }),
    });
    command.onStart(child);
    child.once("error", (error) =>
      reject(
        new EdgeError(
          "RELKIT_CHECK_STAGE_FAILED",
          "A step of the check could not be started.",
          error,
        ),
      ),
    );
    child.once("close", (status, signal) =>
      resolve(status ?? (signal === null ? 1 : 128 + constants.signals[signal])),
    );
  });
}

/**
 * Runs the project's compiler with its output in the stage directory.
 * @param compiler - Launcher, arguments and directory.
 * @param file - Path of a stage file.
 * @param onStart - Receives the compiler process.
 * @returns The compiler's exit status, -1 when it could not start.
 */
async function compileStage(
  compiler: CheckStageCompiler,
  file: (name: keyof typeof CHECK_STAGE_FILES) => string,
  onStart: (child: ChildProcess) => void,
): Promise<number> {
  const outputs = [openSync(file("stdout"), "w"), openSync(file("stderr"), "w")] as const;
  try {
    return await spawnStage({
      args: compiler.args,
      cwd: compiler.cwd,
      stdio: ["ignore", ...outputs],
      environment: { NO_COLOR: "1" },
      onStart,
    }).catch((error: Error) => {
      const { message } = error.cause instanceof Error ? error.cause : error;
      writeFileSync(file("stderr"), message);
      return -1;
    });
  } finally {
    for (const output of outputs) closeSync(output);
  }
}

/**
 * Times the steps of a check for `--timings`: the last stage prints the whole check, the
 * lifetimes of the other processes included. This process runs no Effect, so it reads the
 * process clock.
 * @param args - Literal CLI arguments.
 * @param directory - Stage directory.
 * @returns A function that runs a step and records its time when the check is timed.
 */
function timedStage(args: readonly string[], directory: string) {
  const timedCheck = timingsFormatOf(args) !== undefined;
  return async (name: string, work: () => Promise<number>): Promise<number> => {
    const start = sinceOrigin();
    const status = await work();
    if (timedCheck) recordStageTime(directory, { name, start, duration: sinceOrigin() - start });
    return status;
  };
}
