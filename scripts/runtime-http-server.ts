/** Processes of the runtime HTTP suite: commands, free ports and the production server under test. */
import { join } from "node:path";

/** Runtimes the suite runs on. */
export type SuiteRuntime = "bun" | "node";

/** The runtime under test and the executable that serves it. */
export interface SuiteTarget {
  readonly runtime: SuiteRuntime;
  readonly executable: string;
}

/**
 * Runs one command to completion with inherited output.
 * @param command - Executable and arguments.
 * @param cwd - Working directory.
 * @param env - Extra environment variables.
 */
export async function run(
  command: readonly string[],
  cwd: string,
  env: Readonly<Record<string, string>> = {},
) {
  const child = Bun.spawn([...command], {
    cwd,
    env: { ...process.env, ...env },
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await child.exited;
  if (code !== 0) throw new Error(`${command.join(" ")} failed in ${cwd} (exit ${code})`);
}

/** @returns A port no listener holds right now. */
export function freePort(): number {
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response() });
  const port = probe.port ?? 0;
  void probe.stop(true);
  return port;
}

/**
 * Starts the production server and waits until it reports ready.
 * @param suite - Runtime and executable.
 * @param project - Built project root.
 * @param port - Listener port.
 * @param env - Extra environment variables.
 * @param log - File that receives the server's output instead of this process.
 * @returns The running child.
 */
export async function startServer(
  suite: SuiteTarget,
  project: string,
  port: number,
  env: Readonly<Record<string, string>> = {},
  log?: string,
) {
  const entry = join(project, ".relkit/build/server/index.js");
  const command =
    suite.runtime === "node"
      ? [suite.executable, entry]
      : [suite.executable, "run", "--no-env-file", entry];
  const child = Bun.spawn(command, {
    cwd: project,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      ...env,
    },
    stdout: log === undefined ? "inherit" : Bun.file(log),
    stderr: log === undefined ? "inherit" : Bun.file(`${log}.stderr`),
  });
  const budgetSeconds = 60;
  const deadline = Date.now() + budgetSeconds * 1000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null)
      throw new Error(
        `The ${suite.runtime} server exited with ${child.exitCode} before it was ready.`,
      );
    const ready = await fetch(`http://127.0.0.1:${port}/_relkit/v1/health/ready`).then(
      (response) => response.status === 200,
      () => false,
    );
    if (ready) return child;
    await Bun.sleep(250);
  }
  child.kill();
  throw new Error(`The ${suite.runtime} server was not ready within ${budgetSeconds} seconds.`);
}

/**
 * Reads the version the executable reports.
 * @param executable - Runtime executable.
 * @returns Its `--version` output.
 */
export async function runtimeVersion(executable: string): Promise<string> {
  const child = Bun.spawn([executable, "--version"], { stdout: "pipe", stderr: "ignore" });
  return (await new Response(child.stdout).text()).trim();
}
