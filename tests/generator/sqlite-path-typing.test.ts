/** Generated database additions must compile through the actual CLI boundary. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  project,
  add,
  linkDependencies,
  registerAddCleanup,
  withoutStarterExports,
} from "./add-acceptance-fixture.js";

registerAddCleanup();
const cli = resolve(import.meta.dir, "../../packages/cli/src/bin.ts");

/**
 * Runs the source CLI in the project.
 * @param root - Project root.
 * @param args - CLI arguments.
 * @returns Exit status and output.
 */
async function relkit(root: string, args: readonly string[]) {
  const child = Bun.spawn([process.execPath, cli, ...args], {
    cwd: root,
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

test("SQLite database and auth additions pass the native project check", async () => {
  const root = await project("minimal");
  await add(root, ["database", "--driver", "sqlite", "--no-install"]);
  await add(root, ["auth", "--database-dialect", "sqlite", "--no-install"]);
  await linkDependencies(root);
  const generated = await relkit(root, ["auth", "generate"]);
  expect(generated.code, generated.stdout + generated.stderr).toBe(0);
  const { code, stdout, stderr } = await relkit(root, ["check", "--project-root", root, "--json"]);
  const result = JSON.parse(stdout);
  expect(code, JSON.stringify({ diagnostics: result.diagnostics, stderr })).toBe(0);
  expect(result.ok).toBe(true);
  expect(result.activatable).toBe(true);
  expect(withoutStarterExports(root, result.diagnostics)).toEqual([]);
}, 30_000);
