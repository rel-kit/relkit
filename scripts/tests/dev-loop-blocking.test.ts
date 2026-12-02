/** Covers which missed budgets fail the development-loop budget gate in release readiness. */
import { expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { DEV_LOOP_BUDGETS } from "../dev-loop-benchmark/budgets.js";
import { measurement, writeReports } from "./dev-loop-container.fixture.js";

const root = resolve(import.meta.dir, "../..");

/**
 * Runs the budget gate.
 * @param args - Gate arguments.
 * @returns Exit code and output.
 */
function gate(args: readonly string[]): { code: number; stdout: string; stderr: string } {
  const result = Bun.spawnSync([process.execPath, "scripts/check-dev-loop-budgets.ts", ...args], {
    cwd: root,
  });
  return {
    code: result.exitCode,
    stdout: result.stdout.toString(),
    stderr: result.stderr.toString(),
  };
}

test("the 100-function memory budget blocks while reload is advisory, as in release readiness", () => {
  const limit = DEV_LOOP_BUDGETS.find(({ functions }) => functions === 100)!.memoryAddedMib;
  const adding = (added: readonly number[]) =>
    measurement(added.map((mib) => ({ p95At100: 1_500, checkMibAt100: 320 + mib })));
  const directory = writeReports({
    "over.json": adding([limit - 5, limit + 2, limit + 1]),
    "under.json": adding([limit - 5, limit + 20, limit - 1]),
  });
  try {
    const over = gate(["--advisory", "reload-p95", "--report", join(directory, "over.json")]);
    expect(over.code).toBe(1);
    expect(over.stderr).toContain("::warning::Budget missed: 100 functions: reload p95 1500.0 ms");
    expect(over.stderr).toMatch(
      new RegExp(`^Budget missed: 100 functions: relkit check adds ${limit + 1}.0 MiB`, "mu"),
    );
    // The median of the three runs decides.
    const under = gate(["--advisory", "reload-p95", "--report", join(directory, "under.json")]);
    expect(under.code).toBe(0);
    expect(gate(["--report", join(directory, "under.json")]).code).toBe(1);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
