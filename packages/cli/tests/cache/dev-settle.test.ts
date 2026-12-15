/**
 * A cached `relkit dev` start settles after "Ready": the check worker started after readiness
 * checks once, so its warm evaluator is running before the first save, and the type-check ends
 * its first pass. `--timings=json` prints when that happened, after the start's report; the
 * development-loop benchmark waits for it before its saves.
 */
import { expect, test } from "bun:test";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const BIN = resolve(import.meta.dir, "../../src/bin.ts");

/**
 * Starts `relkit dev --timings=json` and waits for a line of its output.
 * @param root - Project root and working directory.
 * @param until - Pattern the output must match.
 * @returns The running command and what it printed by then.
 */
function devUntil(root: string, until: RegExp): Promise<{ child: ChildProcess; output: string }> {
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [BIN, "dev", "--timings=json"], {
      cwd: root,
      env: { ...process.env, PORT: "0" },
    });
    let output = "";
    const timer = setTimeout(() => fail(new Error(`No ${until} in:\n${output}`)), 90_000);
    const read = (chunk: Buffer) => {
      output += chunk.toString();
      if (!until.test(output)) return;
      clearTimeout(timer);
      done({ child, output });
    };
    child.stdout.on("data", read);
    child.stderr.on("data", read);
    child.on("error", fail);
  });
}

/**
 * Stops a dev command and waits for it.
 * @param child - The running command.
 */
async function stop(child: ChildProcess): Promise<void> {
  const closed = new Promise((resolve) => child.once("close", resolve));
  child.kill("SIGINT");
  await closed;
}

/**
 * Lists the command lines of a process's descendants.
 * @param pid - Ancestor.
 * @returns Their command lines.
 */
function descendantCommands(pid: number): readonly string[] {
  const rows = spawnSync("ps", ["-axo", "pid=,ppid=,command="], { encoding: "utf8" })
    .stdout.split("\n")
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/u.exec(line))
    .filter((match) => match !== null)
    .map((match) => ({ pid: Number(match[1]), parent: Number(match[2]), command: match[3]! }));
  const mine = new Set([pid]);
  for (let grown = true; grown;) {
    grown = false;
    for (const row of rows)
      if (mine.has(row.parent) && !mine.has(row.pid)) {
        mine.add(row.pid);
        grown = true;
      }
  }
  return rows.filter((row) => row.pid !== pid && mine.has(row.pid)).map((row) => row.command);
}

test("a cached start settles with a warm evaluator before the first save", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(root, "tsconfig.json"), JSON.stringify({ include: ["src/**/*.ts"] }));
  // The first start fills the cache, with the seed the next start's worker takes.
  await stop((await devUntil(root, /\bReady\b/u)).child);
  const { child, output } = await devUntil(root, /\{"settled":.*\}/u);
  const commands = descendantCommands(child.pid!);
  await stop(child);
  expect(output).toMatch(/cache\s+hit/u);
  const line = output.split("\n").find((text) => text.startsWith('{"settled"'))!;
  const { settled } = JSON.parse(line) as {
    readonly settled: { afterReady: number; worker: number; typecheck: number };
  };
  expect(settled.afterReady).toBe(Math.max(settled.worker, settled.typecheck));
  expect(commands.some((command) => command.includes("evaluator-warm-child"))).toBe(true);
}, 240_000);
