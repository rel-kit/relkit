/**
 * Covers the development-loop benchmark's pure parts: application generation, the latency
 * summary, and the budget verdict, including the failure a slow reload must produce.
 */
import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { generateBenchmarkApp } from "../dev-loop-benchmark/app-generator.js";
import { budgetViolations, DEV_LOOP_BUDGETS } from "../dev-loop-benchmark/budgets.js";
import { overlaps, summarizeTree } from "../dev-loop-benchmark/memory-measure.js";
import { summarize } from "../dev-loop-benchmark/reload-measure.js";
import {
  parseTimings,
  spreadFunctions,
  stageSum,
} from "../dev-loop-benchmark/cached-run-measure.js";
import type { BenchmarkHost, SizeMeasurement } from "../dev-loop-benchmark/benchmark.types.js";

const root = resolve(import.meta.dir, "../..");
const host: BenchmarkHost = {
  bun: "1.3.10",
  platform: "linux",
  arch: "x64",
  os: "6",
  cpu: "test CPU",
  cpus: 4,
  memoryBytes: 16 * 1_073_741_824,
  runner: "local",
};

/**
 * Builds one size measurement.
 * @param functions - Function count.
 * @param p95Ms - Reload p95.
 * @param addedMib - MiB the check adds to tsc.
 * @returns Measurement with the given values.
 */
function size(functions: number, p95Ms: number, addedMib: number): SizeMeasurement {
  const tsc = 320 * 1_048_576;
  const check = tsc + addedMib * 1_048_576;
  return {
    functions,
    reload: { samplesMs: [p95Ms], medianMs: p95Ms, p95Ms, maximumMs: p95Ms, firstStartMs: 1 },
    check: { peakBytes: check, durationMs: 1, exitCode: 0 },
    tsc: { peakBytes: tsc, durationMs: 1, exitCode: 0 },
    memoryRatio: check / tsc,
  };
}

test("generates one function, one route and ten-function services per size", () => {
  const apps = mkdtempSync(join(tmpdir(), "relkit-dev-loop-apps-"));
  try {
    const app = generateBenchmarkApp(root, apps, 25);
    expect(readdirSync(join(app.root, "src/routes"))).toHaveLength(25);
    expect(readdirSync(join(app.root, "src/services"))).toHaveLength(3);
    expect(readFileSync(join(app.root, app.editedFile), "utf8")).toContain('"f0 v0"');
    expect(existsSync(join(app.root, "node_modules/relkit/package.json"))).toBe(true);
  } finally {
    rmSync(apps, { recursive: true, force: true });
  }
});

test("summarizes latency with nearest-rank p95", () => {
  const summary = summarize(Array.from({ length: 20 }, (_, index) => index + 1));
  expect(summary.medianMs).toBe(10.5);
  expect(summary.p95Ms).toBe(19);
  expect(summary.maximumMs).toBe(20);
});

test("passes only when every size meets its reload and memory budget", () => {
  const passing = DEV_LOOP_BUDGETS.map((budget) =>
    size(budget.functions, budget.reloadP95Ms - 1, budget.memoryAddedMib),
  );
  expect(budgetViolations(passing, host)).toEqual([]);
  const slow = passing.map((entry) => (entry.functions === 100 ? size(100, 1_200, 0) : entry));
  const [violation] = budgetViolations(slow, host);
  expect(violation?.metric).toBe("reload-p95");
  expect(violation?.message).toContain("1200.0 ms is not below 1000 ms");
  expect(violation?.message).toContain("test CPU");
  expect(budgetViolations(passing.slice(0, 2), host)[0]?.metric).toBe("missing");
});

test("the budget gate fails on the injected-delay fixture and names the value and host", () => {
  const gate = Bun.spawnSync(
    [
      process.execPath,
      "scripts/check-dev-loop-budgets.ts",
      "--report",
      "scripts/tests/fixtures/dev-loop-injected-delay.json",
    ],
    { cwd: root },
  );
  expect(gate.exitCode).toBe(1);
  const stderr = gate.stderr.toString();
  expect(stderr).toContain("100 functions: reload p95 1450.0 ms is not below 1000 ms");
  expect(stderr).toContain("Injected-delay fixture");
  expect(stderr.match(/Budget missed/g)).toHaveLength(1);
});

test("the memory budget is what check adds to tsc, and only 100 functions block", () => {
  const limit = (functions: number) =>
    DEV_LOOP_BUDGETS.find((budget) => budget.functions === functions)!.memoryAddedMib;
  for (const functions of [10, 100, 500]) {
    const sizes = DEV_LOOP_BUDGETS.map((budget) =>
      size(budget.functions, 1, limit(budget.functions) + (budget.functions === functions ? 1 : 0)),
    );
    const violations = budgetViolations(sizes, host);
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ metric: "check-memory", functions });
    expect(violations[0]?.blocking).toBe(functions === 100);
    expect(violations[0]?.message).toContain(`adds ${limit(functions) + 1}.0 MiB to tsc`);
    expect(violations[0]?.message).toMatch(/\d\.\d\d×\), above \d+ MiB/u);
  }
});

test("a process beside the compiler misses the budget", () => {
  const base = DEV_LOOP_BUDGETS.map((budget) => size(budget.functions, 1, 0));
  const overlapped = base.map((entry) => ({
    ...entry,
    check: { ...entry.check, compilerSamples: 20, overlapSamples: 3 },
  }));
  const violations = budgetViolations(overlapped, host);
  expect(violations.map(({ metric }) => metric)).toEqual(Array(3).fill("check-processes"));
  expect(violations[1]?.message).toContain("in 3 of 20 samples");
});

test("a process tree sample finds the compiler and what runs beside it", () => {
  const tsc = "20 10 300 S bun /app/node_modules/typescript/bin/tsc -p /app/.relkit/check-1";
  const native = "21 20 900 R /app/node_modules/@typescript/typescript-linux-x64/lib/tsc -p x";
  const rows = (...lines: string[]) => ["10 1 100 S bun bin.js check", ...lines].join("\n");
  expect(summarizeTree(10, rows(tsc, native, "30 1 5000 R other"))).toEqual({
    bytes: 1_300 * 1_024,
    compiler: [20, 21],
    others: [],
  });
  expect(summarizeTree(10, rows("11 10 200 S bun bin.js check", "12 11 50 S bun run -"))).toEqual({
    bytes: 350 * 1_024,
    compiler: [],
    others: [11, 12],
  });
  expect(summarizeTree(10, rows(tsc, "11 10 0 Z (bun)")).others).toEqual([]);
  expect(summarizeTree(10, rows(tsc, "21 20 0 R [tsc]")).others).toEqual([]);
  const beside = summarizeTree(10, rows(tsc, "11 10 200 S bun bin.js check"));
  const alone = summarizeTree(10, rows(tsc));
  // A sample that caught one exiting and the other starting is no proof; two in a row are.
  expect(overlaps(undefined, beside)).toBe(false);
  expect(overlaps(alone, beside)).toBe(false);
  expect(overlaps(beside, alone)).toBe(false);
  expect(overlaps(beside, beside)).toBe(true);
});

test("the advisory gate turns a missed budget into a warning annotation and exits 0", () => {
  const gate = Bun.spawnSync(
    [
      process.execPath,
      "scripts/check-dev-loop-budgets.ts",
      "--advisory",
      "--report",
      "scripts/tests/fixtures/dev-loop-injected-delay.json",
    ],
    { cwd: root },
  );
  expect(gate.exitCode).toBe(0);
  expect(gate.stderr.toString()).toContain(
    "::warning::Budget missed: 100 functions: reload p95 1450.0 ms is not below 1000 ms",
  );
  expect(gate.stdout.toString()).toContain("1 budget(s) missed; none of them blocks.");
});

test("reads a --timings=json report and sums named stages", () => {
  const stages = [
    { name: "cli.load", label: "load the CLI", duration: 400, depth: 0 },
    { name: "project.evaluate", label: "evaluate modules", duration: 250, depth: 2 },
    { name: "project.evaluate", label: "evaluate modules", duration: 50, depth: 2 },
  ];
  const stderr = `cache  hit\n{"timings":${JSON.stringify({ total: 900, outside: 10, stages })}}\n`;
  const run = { wallMs: 950, ...parseTimings(stderr) };
  expect(run.totalMs).toBe(900);
  expect(stageSum(run, ["project.evaluate"])).toBe(300);
  expect(() => parseTimings("no report")).toThrow("No --timings=json report");
});

test("spreads changed handlers over the application", () => {
  const app = { root: "", functions: 100, editedFile: "", route: "/f0" };
  expect(spreadFunctions(app, 3)).toEqual([0, 50, 99]);
  expect(spreadFunctions(app, 1)).toEqual([0]);
});
