/** Processes of the runtime HTTP suite: commands, free ports and the production server under test. */
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

/** Wrangler release that serves the Workers bundle locally (workerd); the generator pins the same. */
export const RUNTIME_SUITE_WRANGLER = "wrangler@4.151.3";

/** Runtimes the suite runs on. */
export type SuiteRuntime = "bun" | "node" | "workers";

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
    suite.runtime === "workers"
      ? await workersCommand(project, port)
      : suite.runtime === "node"
        ? [suite.executable, entry]
        : [suite.executable, "run", "--no-env-file", entry];
  const child = Bun.spawn(command, {
    cwd: project,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      WRANGLER_SEND_METRICS: "false",
      ...env,
    },
    stdout: log === undefined ? "inherit" : Bun.file(log),
    stderr: log === undefined ? "inherit" : Bun.file(`${log}.stderr`),
  });
  // The first Workers run may download wrangler and workerd before serving.
  const budgetSeconds = suite.runtime === "workers" ? 180 : 60;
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
 * Writes the minimal wrangler configuration for the built Workers bundle and returns the command
 * that serves it locally in workerd.
 * @param project - Built project root.
 * @param port - Listener port.
 * @returns `bunx wrangler dev` with the configuration and address.
 */
async function workersCommand(project: string, port: number): Promise<string[]> {
  const directory = join(project, ".relkit/runtime-http-suite");
  await mkdir(directory, { recursive: true });
  const config = join(directory, "wrangler.jsonc");
  await writeFile(
    config,
    `${JSON.stringify(
      {
        name: "relkit-runtime-http-suite",
        main: "../build/server/index.js",
        compatibility_date: "2026-10-01",
        compatibility_flags: ["nodejs_compat"],
        assets: { directory: "../build/public" },
      },
      null,
      2,
    )}\n`,
  );
  return [
    process.execPath,
    "x",
    RUNTIME_SUITE_WRANGLER,
    "dev",
    "--config",
    config,
    "--ip",
    "127.0.0.1",
    "--port",
    String(port),
  ];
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
