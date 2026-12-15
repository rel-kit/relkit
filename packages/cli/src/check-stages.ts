/**
 * Runs `relkit check` as three processes, so their memory does not add up: the CLI discovers,
 * evaluates and normalizes the project and exits; then the project's own compiler runs; then the
 * CLI reports both. This process only starts them and loads none of the CLI.
 */
import { spawn, type ChildProcess } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { constants, tmpdir } from "node:os";
import { join } from "node:path";
import {
  CHECK_STAGE_FILES,
  CHECK_STAGE_VARIABLE,
  type CheckStageCompiler,
} from "./check-stages.types.js";
import {
  sinceOrigin,
  timingsFormatOf,
  timingsOriginEnvironment,
} from "./timings/timings-process.js";
import { recordStageTime } from "./timings/timings-stage-files.js";

const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/**
 * Tells whether an invocation is a plain `relkit check`.
 * @param args - Literal CLI arguments.
 * @param environment - Process environment; a stage of a check does not start stages.
 * @returns True when the invocation runs in stages.
 */
export function shouldStageCheck(
  args: readonly string[],
  environment: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return args[0] === "check" && environment[CHECK_STAGE_VARIABLE] === undefined;
}

/**
 * Runs the stages of one check.
 * @param entry - Absolute CLI entry point.
 * @param args - Literal CLI arguments.
 * @returns Exit status of the stage that ended the check.
 */
export async function runStagedCheck(entry: string, args: readonly string[]): Promise<number> {
  const directory = mkdtempSync(join(tmpdir(), "relkit-check-"));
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
  const run = (
    processArgs: readonly string[],
    cwd: string | undefined,
    stdio: "inherit" | readonly ["ignore", number, number],
    environment: Readonly<Record<string, string>>,
  ) =>
    new Promise<number>((resolve, reject) => {
      child = spawn(process.execPath, processArgs, {
        stdio: stdio === "inherit" ? stdio : [...stdio],
        env: { ...process.env, ...environment },
        ...(cwd === undefined ? {} : { cwd }),
      });
      child.once("error", reject);
      child.once("close", (status, signal) =>
        resolve(status ?? (signal === null ? 1 : 128 + constants.signals[signal])),
      );
    });
  const stage = (name: string) =>
    run([...process.execArgv, entry, ...args], undefined, "inherit", {
      ...timingsOriginEnvironment(),
      [CHECK_STAGE_VARIABLE]: `${name}:${directory}`,
    });
  // With --timings the last stage prints the whole check, these two process lifetimes included.
  // This process runs no Effect, so it reads the process clock.
  const timedCheck = timingsFormatOf(args) !== undefined;
  const timed = async (name: string, work: () => Promise<number>) => {
    const start = sinceOrigin();
    const status = await work();
    if (timedCheck) recordStageTime(directory, { name, start, duration: sinceOrigin() - start });
    return status;
  };
  try {
    const prepared = await timed("check.stage.prepare", () => stage("prepare"));
    if (!existsSync(file("compiler"))) return prepared;
    const compiler = JSON.parse(readFileSync(file("compiler"), "utf8")) as CheckStageCompiler;
    try {
      if (stopped === undefined) {
        const outputs = [openSync(file("stdout"), "w"), openSync(file("stderr"), "w")] as const;
        const exitCode = await timed("check.stage.compiler", () =>
          run(compiler.args, compiler.cwd, ["ignore", ...outputs], { NO_COLOR: "1" }).catch(
            (error: Error) => {
              writeFileSync(file("stderr"), error.message);
              return -1;
            },
          ),
        );
        for (const output of outputs) closeSync(output);
        writeFileSync(file("exit"), JSON.stringify(exitCode));
      }
      return await stage(stopped === undefined ? "finish" : `stopped-${stopped}`);
    } finally {
      if (compiler.probes !== undefined) rmSync(compiler.probes, { recursive: true, force: true });
    }
  } finally {
    for (const remove of handlers) remove();
    rmSync(directory, { recursive: true, force: true });
  }
}
