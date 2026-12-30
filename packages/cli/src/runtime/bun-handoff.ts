/**
 * Keeps Bun projects on Bun. The executables start with `#!/usr/bin/env node`, so `bun run dev`
 * (which honours the shebang) starts the CLI on Node when Node is installed. When a Bun command
 * invoked the CLI (`npm_config_user_agent` starts with `bun/`) and the CLI runs on Node, it runs
 * itself again on Bun and exits with Bun's status.
 */
import { spawn } from "node:child_process";
import { printEdge } from "../edge-failure.js";
import { timingsOriginEnvironment } from "../timings/timings-process.js";
import { constants } from "node:os";

/**
 * Tells whether this Node process should hand the invocation to Bun.
 * @param environment - Process environment.
 * @returns Whether a Bun command invoked this Node process.
 */
export function shouldHandOffToBun(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return (
    typeof process.versions.bun !== "string" &&
    (environment["npm_config_user_agent"] ?? "").startsWith("bun/") &&
    environment["RELKIT_BUN_HANDOFF"] !== "0"
  );
}

/**
 * Runs an entry point on Bun with the same arguments, forwarding interruption.
 * @param entry - Absolute entry point.
 * @param args - Original arguments.
 * @returns Bun's exit status, or undefined when Bun is not installed (the caller runs on Node).
 */
export function handOffToBun(entry: string, args: readonly string[]): Promise<number | undefined> {
  return new Promise((resolve) => {
    const child = spawn("bun", [entry, ...args], {
      stdio: "inherit",
      env: { ...process.env, ...timingsOriginEnvironment(), RELKIT_BUN_HANDOFF: "0" },
    });
    const handlers = (["SIGINT", "SIGTERM", "SIGHUP"] as const).map((signal) => {
      const handler = () => void child.kill(signal);
      process.on(signal, handler);

      return () => process.off(signal, handler);
    });
    let failed = false;
    const cleanup = () => handlers.forEach((remove) => remove());
    child.once("error", (error) => {
      failed = true;
      cleanup();
      const warning = {
        code: "RELKIT_BUN_REQUIRED",
        message: `Bun could not be started (${error.message}), so this command runs on Node.`,
        severity: "warning",
      } as const;
      void printEdge(warning, args).finally(() => resolve(undefined));
    });
    child.once("close", (status, signal) => {
      cleanup();
      // Node also closes a process that never started, with a negative status.
      if (failed) return;
      resolve(status ?? (signal ? 128 + constants.signals[signal] : 1));
    });
  });
}
