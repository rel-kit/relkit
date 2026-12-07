/** Owns disposable applications for CLI tests that run the built executable on Node. */
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach } from "bun:test";

const repository = resolve(import.meta.dir, "../../../..");
const roots: string[] = [];
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

export async function app() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "relkit db test ")));
  roots.push(root);
  await writeFile(join(root, "package.json"), JSON.stringify({ dependencies: {} }));
  await writeFile(join(root, "relkit.config.ts"), "export default {};\n");
  await mkdir(join(root, "node_modules"));
  return root;
}

export async function write(root: string, path: string, text: string) {
  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), text);
}

/** Built CLI executable; tests that run the CLI on Node need `turbo run build --filter=@relkit/cli`. */
export const builtCli = join(repository, "packages/cli/dist/bin.js");

/**
 * Runs the built CLI on Node from the app directory, with the Bun hand-off disabled.
 * @param root - Application root and working directory.
 * @param args - CLI arguments after the executable.
 * @param environment - Values set (or, when undefined, removed) on top of the test's environment.
 * @returns Exit status and captured output.
 */
export async function nodeCli(
  root: string,
  args: readonly string[],
  environment: Record<string, string | undefined> = {},
) {
  const env: Record<string, string | undefined> = {
    ...process.env,
    RELKIT_BUN_HANDOFF: "0",
    npm_config_user_agent: undefined,
    // `bun test` sets NODE_ENV=test; a user's shell normally leaves it unset.
    NODE_ENV: undefined,
    ...environment,
  };
  const child = Bun.spawn(["node", builtCli, ...args], {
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
