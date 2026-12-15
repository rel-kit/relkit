/**
 * Verifies `relkit check --timings` through the executable, which runs the check in stages: a
 * check that ends in its first stage, on an error before the type-check, still prints its table,
 * and a check that runs every stage prints one table with the type-check process as a stage. An
 * origin inherited from an unrelated parent process is not used: the total stays the check's own.
 */
import { expect, test } from "bun:test";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "ES2022",
    module: "ESNext",
    moduleResolution: "Bundler",
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  },
  include: ["src/**/*.ts", "relkit.config.ts"],
});

const BIN = fileURLToPath(new URL("../../src/bin.ts", import.meta.url));
// The published entry is bundled apart from the command code it loads.
const BUILT_BIN = fileURLToPath(new URL("../../dist/bin.js", import.meta.url));

/**
 * Runs the executable and returns its standard error lines.
 * @param args - CLI arguments.
 * @returns Exit status and the lines written to standard error.
 */
async function bin(args: readonly string[], entry = BIN) {
  const child = Bun.spawn([process.execPath, entry, ...args], {
    stdout: "ignore",
    stderr: "pipe",
    // A stale origin a parent left in the environment, a day before this run.
    env: { ...process.env, NO_COLOR: "1", RELKIT_TIMINGS_ORIGIN: String(Date.now() - 86_400_000) },
  });
  const stderr = await new Response(child.stderr).text();
  return { code: await child.exited, lines: stderr.split("\n") };
}

/**
 * Reads the total of a printed table.
 * @param lines - Standard error lines.
 * @returns Milliseconds.
 */
function total(lines: readonly string[]): number {
  const line = lines.find((entry) => /^ {2}total +\d+ ms$/.test(entry));
  return Number(/(\d+) ms$/.exec(line ?? "")?.[1]);
}

test("a check that ends in its first stage still prints its timings", async () => {
  const root = await copyProject("tests/compiler/fixtures/error-duplicate-id");
  const { code, lines } = await bin(["check", "--project-root", root, "--timings"]);
  expect(code).not.toBe(0);
  expect(lines).toContain("timings");
  expect(lines.some((line) => /^ {2,}evaluate modules/.test(line))).toBe(true);
  expect(total(lines)).toBeLessThan(60_000);
}, 120_000);

test("a check that runs every stage prints one table with the type-check process", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  // A project `tsconfig` makes the check run the compiler stage.
  await writeFile(join(root, "tsconfig.json"), TSCONFIG);
  const { code, lines } = await bin(["check", "--project-root", root, "--timings"]);
  expect(code).toBe(0);
  expect(lines.filter((line) => line === "timings")).toHaveLength(1);
  expect(lines.some((line) => /^ {2}check: type-check +\d+ ms$/.test(line))).toBe(true);
  expect(total(lines)).toBeLessThan(60_000);
}, 120_000);

test("the built executable's staged check totals the whole invocation", async () => {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await writeFile(join(root, "tsconfig.json"), TSCONFIG);
  const { code, lines } = await bin(["check", "--project-root", root, "--timings=json"], BUILT_BIN);
  expect(code).toBe(0);
  const report = lines.find((line) => line.startsWith('{"timings"'));
  const { timings } = JSON.parse(report ?? "{}") as {
    timings: { total: number; stages: { name: string; start: number; duration: number }[] };
  };
  const prepare = timings.stages.find((stage) => stage.name === "check.stage.prepare");
  // The last stage's process alone is shorter than the first stage the starting process timed.
  expect(prepare).toBeDefined();
  expect(timings.total).toBeGreaterThanOrEqual(prepare!.start + prepare!.duration);
}, 120_000);
