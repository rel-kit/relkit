/**
 * Covers the development-loop benchmark: application generation, the latency summary, the
 * budget verdict, including the failure a slow reload must produce, and the start, build and
 * check cases measured with the built CLI on a small generated application.
 */
import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { generateBenchmarkApp } from "../dev-loop-benchmark/app-generator.js";
import {
  budgetViolations,
  DEV_LOOP_BUDGETS,
  enforcedViolations,
} from "../dev-loop-benchmark/budgets.js";
import { overlaps, summarizeTree } from "../dev-loop-benchmark/memory-measure.js";
import { summarize } from "../dev-loop-benchmark/reload-measure.js";
import {
  measureCommand,
  parseTimings,
  spreadFunctions,
  stageSum,
} from "../dev-loop-benchmark/cached-run-measure.js";
import { copiesUntracked } from "../dev-loop-benchmark/container-mode.js";
import {
  generatedProject,
  measureStartAndBuild,
  startReused,
} from "../dev-loop-benchmark/start-build-measure.js";
import { START_BUILD_CASES } from "../dev-loop-benchmark/start-build-cases.js";
import { functionFile } from "../dev-loop-benchmark/app-generator.js";
import { startBuild } from "./dev-loop-container.fixture.js";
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
    { name: "project.evaluate", label: "evaluate modules", duration: 250, depth: 1 },
    { name: "project.evaluate", label: "evaluate modules", duration: 50, depth: 1 },
    { name: "project.import", label: "import a module", duration: 7, depth: 2, detail: "f0" },
  ];
  const stderr = `cache  hit\n{"timings":${JSON.stringify({ total: 900, outside: 10, stages })}}\n`;
  const run = { wallMs: 950, ...parseTimings(stderr) };
  expect(run.totalMs).toBe(900);
  expect(stageSum(run, ["project.evaluate"])).toBe(300);
  // Only the top-level stages and their children are kept in a report.
  expect(run.stages.map((stage) => stage.depth)).toEqual([0, 1, 1]);
  expect(run.stages[0]).toEqual({
    name: "cli.load",
    label: "load the CLI",
    duration: 400,
    depth: 0,
  });
  expect(() => parseTimings("no report")).toThrow("No --timings=json report");
});

test("spreads changed handlers over the application", () => {
  const app = { root: "", functions: 100, editedFile: "", route: "/f0" };
  expect(spreadFunctions(app, 3)).toEqual([0, 50, 99]);
  expect(spreadFunctions(app, 1)).toEqual([0]);
});

test("each unchanged start and build row misses at 1 s, and only the 100-function rows block", () => {
  for (const functions of [10, 100, 500])
    for (const [metric, command] of [
      ["start-unchanged", "start"],
      ["build-unchanged", "build"],
    ] as const) {
      const sizes = DEV_LOOP_BUDGETS.map((budget) => {
        const missed = budget.functions === functions;
        const startMs = missed && command === "start" ? 1_000 : 999;
        const buildMs = missed && command === "build" ? 1_234 : 999;
        return { ...size(budget.functions, 1, 0), startBuild: startBuild(startMs, buildMs) };
      });
      const violations = budgetViolations(sizes, host);
      expect(violations).toHaveLength(1);
      expect(violations[0]).toMatchObject({ metric, functions, limit: 1_000 });
      expect(violations[0]?.blocking).toBe(functions === 100);
      const value = command === "start" ? "1000" : "1234";
      expect(violations[0]?.message).toBe(
        `${functions} functions: relkit ${command} with nothing changed took ${value} ms, not below 1000 ms on linux/x64, test CPU, local.`,
      );
    }
  // The cases without a budget are never judged, and an older report has no start or build.
  const slowOthers = startBuild(999, 999);
  const others = {
    ...slowOthers,
    cases: { ...slowOthers.cases, startChanged: { wallMs: 9_000 }, buildEmpty: { wallMs: 9_000 } },
  };
  const sizes = DEV_LOOP_BUDGETS.map((budget) => ({
    ...size(budget.functions, 1, 0),
    startBuild: others,
  }));
  expect(budgetViolations(sizes, host)).toEqual([]);
  expect(
    budgetViolations(
      DEV_LOOP_BUDGETS.map((budget) => size(budget.functions, 1, 0)),
      host,
    ),
  ).toEqual([]);
});

test("--advisory keeps a listed metric's 100-function miss from failing --enforce", () => {
  const sizes = DEV_LOOP_BUDGETS.map((budget) => ({
    ...size(budget.functions, 1, 0),
    startBuild: startBuild(1_500, 1_500),
  }));
  const violations = budgetViolations(sizes, host);
  expect(enforcedViolations(violations, []).map(({ metric }) => metric)).toEqual([
    "start-unchanged",
    "build-unchanged",
  ]);
  expect(enforcedViolations(violations, ["start-unchanged"])).toHaveLength(1);
  expect(enforcedViolations(violations, ["start-unchanged", "build-unchanged"])).toEqual([]);
});

test("a start reused the cache only when its cache.outcome stage says hit", () => {
  const stage = (detail: string) => ({
    name: "cache.outcome",
    label: "",
    duration: 1,
    depth: 1,
    detail,
  });
  expect(startReused({ wallMs: 1, stages: [stage("hit")] })).toBe(true);
  expect(startReused({ wallMs: 1, stages: [stage("miss: source changed")] })).toBe(false);
  expect(startReused({ wallMs: 1 })).toBe(false);
});

test("a build or check that does not exit by its deadline is stopped and fails", async () => {
  const directory = mkdtempSync(join(tmpdir(), "relkit-dev-loop-deadline-"));
  try {
    const cli = join(directory, "bin.js");
    const pidFile = join(directory, "pid");
    writeFileSync(
      cli,
      `require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nsetInterval(() => {}, 1_000);\n`,
    );
    const startedAt = performance.now();
    await expect(measureCommand(directory, "build", { cli, deadlineMs: 1_000 })).rejects.toThrow(
      "relkit build did not exit within 1000 ms.",
    );
    expect(performance.now() - startedAt).toBeLessThan(15_000);
    const pid = Number(readFileSync(pidFile, "utf8"));
    expect(() => process.kill(pid, 0)).toThrow();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the container copy leaves untracked environment files, keys and credentials out", () => {
  for (const file of [
    ".env",
    ".env.local",
    "examples/commerce/.env.production",
    "deploy/server.pem",
    "id_ed25519",
    ".npmrc",
    "gcp-credentials.json",
  ])
    expect(copiesUntracked(file)).toBe(false);
  for (const file of ["scripts/new-check.ts", "src/environment.ts", "docs/env.md", "keys.ts"])
    expect(copiesUntracked(file)).toBe(true);
});

test(
  "measures every start, build and check case with the built CLI on a small generated app",
  async () => {
    const cli = join(root, "packages/cli/dist/bin.js");
    expect(existsSync(cli)).toBe(true);
    const apps = mkdtempSync(join(tmpdir(), "relkit-dev-loop-start-build-"));
    try {
      const app = generateBenchmarkApp(root, apps, 10);
      const measured = await measureStartAndBuild(generatedProject(app), { cli });
      expect(Object.keys(measured.cases)).toEqual([...START_BUILD_CASES]);
      for (const name of START_BUILD_CASES) {
        const timed = measured.cases[name];
        expect(timed.wallMs).toBeGreaterThan(0);
        expect(timed.totalMs).toBeGreaterThan(0);
        expect(timed.stages?.some((stage) => stage.name === "cli.load")).toBe(true);
      }
      // The empty-cache and changed starts miss the cache; the unchanged one hits it.
      const lookup = (name: (typeof START_BUILD_CASES)[number]) =>
        measured.cases[name].stages?.find((stage) => stage.name === "cache.outcome")?.detail;
      expect(lookup("startEmpty")).toStartWith("miss");
      expect(lookup("startChanged")).toStartWith("miss");
      expect(lookup("startUnchanged")).toBe("hit");
      expect(measured.startReused).toBe(true);
      expect(measured.buildReused).toBe(true);
      expect(measured.checkReused).toBe(true);
      // The changed handlers are written back.
      expect(readFileSync(join(app.root, functionFile(9)), "utf8")).toContain('"f9 v0"');
    } finally {
      rmSync(apps, { recursive: true, force: true });
    }
  },
  { timeout: 300_000 },
);
