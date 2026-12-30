/** Runs the CLI's executable as a user does, and reads what it printed. */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const BINARY = resolve(import.meta.dirname, "../../src/bin.ts");

/** What one run printed. */
export interface BinaryRun {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * Runs the executable to its end.
 * @param args - Arguments of the command line.
 * @param options - Directory and extra variables.
 * @returns The status and both streams.
 */
export function runBinary(
  args: readonly string[],
  options: { readonly cwd?: string; readonly env?: Readonly<Record<string, string>> } = {},
): BinaryRun {
  const { status, stdout, stderr } = spawnSync("bun", [BINARY, ...args], {
    encoding: "utf8",
    timeout: 60_000,
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    env: { ...process.env, CI: "1", ...options.env },
  });

  return { status, stdout, stderr };
}
