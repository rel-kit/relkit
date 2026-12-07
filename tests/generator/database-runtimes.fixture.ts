/** Runs the CLI or a script of a generated database project on one runtime. */
import { join, resolve } from "node:path";

const repository = resolve(import.meta.dir, "../..");

/**
 * Runs the CLI, or a TypeScript script, on Node or Bun from the project directory. Node runs the
 * built CLI with the Bun hand-off disabled and no package manager user agent; scripts on Node use
 * the CLI's TypeScript hooks.
 * @param runtime - `node` or `bun`.
 * @param root - Working directory.
 * @param args - CLI arguments, or the script path for `script` mode.
 * @param environment - Values added to the environment.
 * @param mode - `cli` or `script`.
 * @returns Exit status and output.
 */
export async function runOn(
  runtime: "node" | "bun",
  root: string,
  args: readonly string[],
  environment: Record<string, string> = {},
  mode: "cli" | "script" = "cli",
) {
  const hooks = join(repository, "packages/cli/dist/runtime/node/typescript-register.js");
  const command =
    runtime === "bun"
      ? mode === "cli"
        ? [process.execPath, join(repository, "packages/cli/src/bin.ts")]
        : [process.execPath, "--no-env-file"]
      : mode === "cli"
        ? ["node", join(repository, "packages/cli/dist/bin.js")]
        : ["node", "--disable-warning=ExperimentalWarning", "--import", hooks];
  const env: Record<string, string | undefined> = {
    ...process.env,
    RELKIT_BUN_HANDOFF: "0",
    npm_config_user_agent: undefined,
    NODE_ENV: undefined,
    ...environment,
  };
  const child = Bun.spawn([...command, ...args], {
    cwd: root,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code, stdout, stderr };
}
