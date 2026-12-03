/** Covers the CI install's time limit and its one repeat. */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { boundedInstall } from "../../scripts/ci-install.js";

let root = "";
let log = "";

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "relkit-ci-install-"));
  log = join(root, "attempts");
});
afterEach(() => rm(root, { recursive: true, force: true }));

const install = (script: string) =>
  boundedInstall(["sh", "-c", `echo attempt >> "${log}"; ${script}`], 500);
const attempts = async () => (await readFile(log, "utf8")).trim().split("\n").length;

test("a passing install runs once", async () => {
  expect(await install("exit 0")).toBe(0);
  expect(await attempts()).toBe(1);
});

test("a failing install keeps its exit code and is not repeated", async () => {
  expect(await install("exit 3")).toBe(3);
  expect(await attempts()).toBe(1);
});

test("an install that stalls once is repeated", async () => {
  const stallOnce = `test -e "${root}/stalled" || { touch "${root}/stalled"; sleep 30; }`;
  expect(await install(stallOnce)).toBe(0);
  expect(await attempts()).toBe(2);
});

test("an install that always stalls fails after two attempts and leaves no process", async () => {
  const pids = join(root, "pids");
  expect(await install(`sleep 30 & echo $! >> "${pids}"; wait`)).toBe(124);
  expect(await attempts()).toBe(2);
  // The kernel reaps a killed process after its parent has gone.
  await Bun.sleep(200);
  for (const pid of (await readFile(pids, "utf8")).trim().split("\n"))
    expect(() => process.kill(Number(pid), 0)).toThrow();
});
