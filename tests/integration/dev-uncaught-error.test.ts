/** An error nothing caught ends `relkit dev` with a printed record and none of its processes left. */
import { afterEach, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { roots } from "../container/lifecycle.fixture.ts";
import { eventProject } from "./events-without-store.fixture.ts";

const CLI = join(import.meta.dir, "../../packages/cli/src/bin.ts");

afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});

/** Lists the processes below one, at any depth. */
function descendants(pid: number): readonly number[] {
  const { stdout } = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" });
  const pairs = stdout
    .trim()
    .split("\n")
    .map((line) => line.trim().split(/\s+/u).map(Number));
  const below = (parent: number): readonly number[] =>
    pairs.filter(([, owner]) => owner === parent).flatMap(([child]) => [child!, ...below(child!)]);

  return below(pid);
}

function isAlive(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

test("an uncaught error in the dev process stops the application and prints", async () => {
  const root = await eventProject("none");
  const preload = join(root, "crash.preload.ts");
  await writeFile(
    preload,
    `process.on("SIGUSR2", () => { throw new Error("lost in the dev process"); });`,
  );
  const dev = spawn(
    process.execPath,
    ["--preload", preload, CLI, "dev", "--port", "0", "--project-root", root],
    { env: { ...process.env, CI: "1" }, stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  const ready = Promise.withResolvers<void>();
  const read = (chunk: Buffer) => {
    output += chunk.toString();
    if (/https?:\/\/(?:localhost|127\.0\.0\.1):\d+/u.test(output)) ready.resolve();
  };
  dev.stdout.on("data", read);
  dev.stderr.on("data", read);
  const closed = once(dev, "close");
  try {
    await Promise.race([ready.promise, closed]);
    const children = descendants(dev.pid!);
    expect(children.length).toBeGreaterThan(0);
    dev.kill("SIGUSR2");
    const [status] = await closed;
    expect(status).toBe(1);
    expect(output).toContain("RELKIT_INTERNAL_ERROR: lost in the dev process");
    expect(children.filter(isAlive)).toEqual([]);
  } finally {
    dev.kill("SIGKILL");
  }
}, 120_000);
