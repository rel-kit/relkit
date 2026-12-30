/**
 * Owns one CLI child until exit, forwarding terminal cancellation before releasing listeners.
 * The child runs on Bun when the launcher runs on Bun or a Bun command invoked it
 * (`npm_config_user_agent` starts with `bun/`), and otherwise on the Node running the launcher.
 */

import { spawn, type ChildProcess } from "node:child_process";
import { constants } from "node:os";
import { causeOf, systemFailure } from "../diagnostics/failure/index.js";
import { LauncherError } from "./launcher-error.js";

/** A closed terminal sends SIGHUP; without it the child would keep running. */
const STOP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/** A package runner subcommand: fetch and run a published package. */
export interface PackageRunner {
  /** Exact package specifier, such as `create-relkit@0.9.0`. */
  readonly runPackage: string;
}

/**
 * Selects the executable and leading arguments for an entry point or package runner.
 * @param entry - Selected physical executable module, or a package to fetch and run.
 * @param environment - Process environment carrying the invoking package manager.
 * @returns Executable, leading arguments and whether it is Bun.
 */
export function launchCommand(
  entry: string | PackageRunner,
  environment: Readonly<Record<string, string | undefined>> = process.env,
): { readonly executable: string; readonly args: readonly string[]; readonly bun: boolean } {
  const agent = environment["npm_config_user_agent"] ?? "";
  const bun = typeof process.versions.bun === "string" || agent.startsWith("bun/");
  const executable = typeof process.versions.bun === "string" ? process.execPath : "bun";
  if (typeof entry === "string")
    return bun
      ? { executable, args: [entry], bun }
      : { executable: process.execPath, args: [entry], bun };
  if (bun) return { executable, args: ["x", entry.runPackage], bun };
  if (agent.startsWith("pnpm/"))
    return { executable: "pnpm", args: ["dlx", entry.runPackage], bun: false };
  return { executable: "npx", args: ["--yes", entry.runPackage], bun: false };
}

/** Executes a literal entrypoint, or fetches and runs a package, and joins its completion.
 * @param entry - Selected physical executable module, or a package runner request.
 * @param args - Original command arguments.
 * @param cwd - Explicit child working directory.
 * @returns The native exit or signal status after cancellation settles.
 */
export function launchBun(
  entry: string | PackageRunner,
  args: readonly string[],
  cwd = process.cwd(),
): Promise<number> {
  const command = launchCommand(entry);
  return new Promise((resolve, reject) => {
    const child = spawn(command.executable, [...command.args, ...args], { cwd, stdio: "inherit" });
    const release = forwardStopSignals(child);
    child.once("error", (cause) => {
      release();
      reject(notStarted(command, cause));
    });
    child.once("close", (status, signal) => {
      release();
      resolve(status ?? (signal ? 128 + constants.signals[signal] : 1));
    });
  });
}

/**
 * Passes stop signals on to a child, which then decides how this process ends.
 * @param child - The running child.
 * @returns A function that stops passing them on.
 */
function forwardStopSignals(child: ChildProcess): () => void {
  const handlers = STOP_SIGNALS.map((signal) => {
    const handler = () => void child.kill(signal);
    process.on(signal, handler);

    return () => process.off(signal, handler);
  });

  return () => handlers.forEach((remove) => remove());
}

/** Names the program that did not start: Bun itself, or the package runner of the invoking tool. */
function notStarted(command: ReturnType<typeof launchCommand>, cause: Error): LauncherError {
  const { executable, bun } = command;
  const missing = "code" in cause && cause.code === "ENOENT";
  const code = bun ? "RELKIT_BUN_REQUIRED" : "RELKIT_PACKAGE_RUNNER_FAILED";

  return new LauncherError(
    {
      code,
      message: missing
        ? `${executable} was not found on PATH.`
        : `${executable} could not be started.`,
      ...(missing ? {} : { causes: [systemFailure(cause) ?? causeOf(cause, code)] }),
    },
    { cause },
  );
}
