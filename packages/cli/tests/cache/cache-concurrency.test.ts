/**
 * Two commands that store at once. `relkit check` and `relkit dev --prepare` run in one project at
 * the same time, twenty times over: both succeed every time, no temporary file is left, and
 * afterwards the cache is complete: its entry names a payload that verifies, so the next check
 * is a hit.
 */
import { expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { readdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const BIN = resolve(import.meta.dir, "../../src/bin.ts");
const ROUNDS = 20;

/**
 * Runs the CLI in a child process.
 * @param root - Project root and working directory.
 * @param args - CLI arguments.
 * @returns Exit status and both streams once the child exits.
 */
function relkit(root: string, args: readonly string[]) {
  return new Promise<{ code: number | null; output: string }>((done) => {
    const child = spawn(process.execPath, [BIN, ...args], { cwd: root });
    let output = "";
    child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
    child.on("close", (code) => done({ code, output }));
  });
}

test("check and dev --prepare at once succeed and leave a complete cache", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  for (let round = 0; round < ROUNDS; round += 1) {
    // Every other round starts from no cache, so both commands write at the same time.
    if (round % 2 === 0) await rm(join(root, ".relkit/cache"), { recursive: true, force: true });
    const runs = await Promise.all([relkit(root, ["check"]), relkit(root, ["dev", "--prepare"])]);
    for (const run of runs) expect(run.code, `round ${round}: ${run.output}`).toBe(0);
  }
  const left = await readdir(join(root, ".relkit/cache"), { recursive: true });
  expect(left.filter((path) => path.includes("staging-"))).toEqual([]);
  const next = await relkit(root, ["check"]);
  expect(next.code, next.output).toBe(0);
  expect(next.output).toMatch(/cache {2}hit/);
}, 300_000);
