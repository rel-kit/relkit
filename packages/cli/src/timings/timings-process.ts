/**
 * The process edge of `--timings`: reading the option from the literal arguments, the shared time
 * origin, and the recorder of one invocation. The first CLI process of a timed `dev`, `check` or
 * `build` takes its own start as the origin. The processes it starts for the same command (the
 * Bun hand-off, the stages of a check, the check worker) receive it in `RELKIT_TIMINGS_ORIGIN`,
 * passed explicitly; every CLI process removes the variable from its own environment at once, so
 * nothing else it starts, such as the application server, inherits it. This module loads no
 * Effect code: the starter of a staged check imports it and stays small.
 */
import { TIMED_COMMANDS } from "./timings-stages.js";
import type { TimingsFormat } from "./timings.types.js";

/** Environment variable holding the invocation's origin and the process that passed it. */
export const TIMINGS_ORIGIN_VARIABLE = "RELKIT_TIMINGS_ORIGIN";

/** The literal forms of the option and the format each selects. */
const TIMINGS_OPTIONS: Readonly<Record<string, TimingsFormat>> = {
  "--timings": "table",
  "--timings=table": "table",
  "--timings=json": "json",
};

/**
 * This process's origin once a timed invocation took it. The published `bin.js` is bundled with
 * its own copy of this module, apart from the command code it loads, so both copies keep the
 * origin in one global slot: the copy that takes and removes the variable shares what it read.
 */
const ORIGIN_SLOT = Symbol.for("relkit.cli.timingsOrigin");
const shared = globalThis as { [ORIGIN_SLOT]?: number };

/**
 * Reads one argument as the `--timings` option.
 * @param argument - One literal CLI argument.
 * @returns The format it selects, or undefined when it is not the option.
 */
export function timingsOptionFormat(argument: string): TimingsFormat | undefined {
  return Object.hasOwn(TIMINGS_OPTIONS, argument) ? TIMINGS_OPTIONS[argument] : undefined;
}

/**
 * Reads the format a timed command asked for.
 * @param argv - Literal CLI arguments, the command first.
 * @returns The last format given to `dev`, `check` or `build`, or undefined.
 */
export function timingsFormatOf(argv: readonly string[]): TimingsFormat | undefined {
  if (!TIMED_COMMANDS.has(argv[0] ?? "")) return undefined;
  return argv.reduce<TimingsFormat | undefined>(
    (format, argument) => timingsOptionFormat(argument) ?? format,
    undefined,
  );
}

/**
 * Rewrites `--timings=json` and `--timings=table` to the flag the command parser declares.
 * @param argv - Literal CLI arguments.
 * @returns The same arguments with the format removed from the option.
 */
export function parserTimingsArguments(argv: readonly string[]): readonly string[] {
  return argv.map((argument) =>
    timingsOptionFormat(argument) === undefined ? argument : "--timings",
  );
}

/**
 * Takes the invocation's origin and removes the variable, so no child inherits it by accident.
 * A timed invocation keeps the origin its parent CLI process passed, or this process's start.
 * @param argv - Literal CLI arguments; without a timed command no origin is kept.
 * @param environment - This process's environment.
 */
export function takeTimingsOrigin(
  argv: readonly string[],
  environment: Record<string, string | undefined> = process.env,
): void {
  const passed = passedOrigin(environment);
  if (shared[ORIGIN_SLOT] !== undefined || timingsFormatOf(argv) === undefined) return;
  shared[ORIGIN_SLOT] = passed ?? performance.timeOrigin;
}

/**
 * Takes the origin in a worker the CLI started with it, which has no command arguments.
 * @param environment - This process's environment.
 * @returns The origin, or this process's start when none was passed.
 */
export function takeWorkerTimingsOrigin(
  environment: Record<string, string | undefined> = process.env,
): number {
  const passed = passedOrigin(environment);
  shared[ORIGIN_SLOT] ??= passed ?? performance.timeOrigin;
  return shared[ORIGIN_SLOT];
}

/**
 * Reads and removes the origin a parent passed. A value is used only when the process that
 * wrote it is this process's parent: one inherited from further up, such as by an application
 * server that `relkit dev` started, is a different invocation's.
 * @param environment - This process's environment.
 * @returns The origin in milliseconds since the epoch, or undefined.
 */
function passedOrigin(environment: Record<string, string | undefined>): number | undefined {
  const [value = "", writer = ""] = (environment[TIMINGS_ORIGIN_VARIABLE] ?? "").split(":");
  delete environment[TIMINGS_ORIGIN_VARIABLE];
  const passed = Number(value);
  return Number(writer) === process.ppid && Number.isFinite(passed) && passed > 0
    ? passed
    : undefined;
}

/**
 * The variable to pass to a process started for the same timed command.
 * @returns The origin as an environment entry, or nothing without a timed invocation.
 */
export function timingsOriginEnvironment(): Readonly<Record<string, string>> {
  const origin = shared[ORIGIN_SLOT];
  return origin === undefined ? {} : { [TIMINGS_ORIGIN_VARIABLE]: `${origin}:${process.pid}` };
}

/**
 * The invocation's origin.
 * @returns Milliseconds since the epoch, this process's start when no origin was taken.
 */
export function timingsOrigin(): number {
  return shared[ORIGIN_SLOT] ?? performance.timeOrigin;
}

/**
 * Milliseconds since the invocation's origin, for code that runs outside an Effect.
 * @returns The elapsed time, from this process's start when no origin was taken.
 */
export function sinceOrigin(): number {
  return Date.now() - timingsOrigin();
}
