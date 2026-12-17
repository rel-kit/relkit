/**
 * Benchmarks the development loop on generated applications with 10, 100 and 500 functions.
 * For each size it measures `relkit check` and plain `tsc` peak process-tree memory, then
 * save-to-serving latency under `relkit dev`, then `relkit dev` to its first response and
 * `relkit build` to its exit with nothing changed, three handlers changed and an empty cache, and
 * `relkit check` with nothing changed, and writes one JSON report with the host, every sample and
 * the budget verdict. `--enforce` exits non-zero when a 100-function budget is missed, unless
 * `--advisory` lists its metric (such as `start-unchanged,build-unchanged` outside the reference
 * container); a miss at 10 or 500 functions is printed and reported. Release readiness uploads the report and the
 * docs benchmarks page renders it.
 *
 * `--container` runs the measurement in the reference container instead (development-loop
 * specification): it builds the image from `dev-loop-benchmark/Dockerfile`, copies the
 * checkout onto a named volume, applies the approved limits and runs the benchmark there
 * `--runs` times, each after the host is quiet. The report keeps every run with the limits
 * read back from its control group and is judged by the median. `--baseline-ref
 * previous-release` (or a tag) measures that release beside the checkout with the same
 * arguments, alternating runs, for the regression check of `check-dev-loop-budgets.ts
 * --previous`.
 *
 * Usage: bun scripts/benchmark-dev-loop.ts [--sizes 10,100,500] [--saves 20]
 *   [--output test-results/dev-loop-benchmark/report.json] [--enforce [--advisory <metrics>]]
 *   [--inject-delay-ms 0]
 *   [--container [--runs 3] [--load-wait-s 600] [--baseline-ref previous-release]
 *   [--baseline-output <dir of --output>/previous-release.json]]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { generateBenchmarkApp } from "./dev-loop-benchmark/app-generator.js";
import {
  addedBytes,
  budgetViolations,
  DEV_LOOP_BUDGETS,
  enforcedViolations,
  mebibytes,
} from "./dev-loop-benchmark/budgets.js";
import { benchmarkHost } from "./dev-loop-benchmark/host.js";
import { readLimitReadback } from "./dev-loop-benchmark/container-limits.js";
import { previousRelease, runContainerMode } from "./dev-loop-benchmark/container-mode.js";
import { measurePeakMemory } from "./dev-loop-benchmark/memory-measure.js";
import { measureReloads } from "./dev-loop-benchmark/reload-measure.js";
import { startBuildLine } from "./dev-loop-benchmark/start-build-cases.js";
import {
  generatedProject,
  measureStartAndBuild,
} from "./dev-loop-benchmark/start-build-measure.js";
import type {
  BudgetViolation,
  DevLoopReport,
  SizeMeasurement,
} from "./dev-loop-benchmark/benchmark.types.js";

const root = resolve(import.meta.dir, "..");

/**
 * Reads one `--name value` option.
 * @param name - Flag name.
 * @param fallback - Value when the flag is absent.
 * @returns The supplied or default value.
 */
function option(name: string, fallback: string): string {
  const index = process.argv.indexOf(name);
  return index < 0 ? fallback : (process.argv[index + 1] ?? fallback);
}

/**
 * Measures one application size.
 * @param functions - Number of functions.
 * @param appsRoot - Directory receiving generated applications.
 * @returns Memory and reload measurements.
 */
async function measureSize(functions: number, appsRoot: string): Promise<SizeMeasurement> {
  const app = generateBenchmarkApp(root, appsRoot, functions);
  const cli = join(root, "packages/cli/dist/bin.js");
  const environment = { ...process.env, NO_COLOR: "1" };
  const check = await measurePeakMemory([process.execPath, cli, "check"], app.root, environment);
  if (check.exitCode !== 0) throw new Error(`relkit check failed for ${functions} functions.`);
  const tscBin = join(app.root, "node_modules/typescript/bin/tsc");
  const tsc = await measurePeakMemory(
    [process.execPath, tscBin, "-p", "tsconfig.json"],
    app.root,
    environment,
  );
  if (tsc.exitCode !== 0) throw new Error(`tsc failed for ${functions} functions.`);
  const reload = await measureReloads(app, {
    cli,
    saves: Number(option("--saves", "20")),
    startDeadlineMs: 120_000,
    saveDeadlineMs: 60_000,
    injectDelayMs: Number(option("--inject-delay-ms", "0")),
  });
  const startBuild = await measureStartAndBuild(generatedProject(app), { cli });
  return {
    functions,
    reload,
    startBuild,
    check,
    tsc,
    memoryRatio: check.peakBytes / tsc.peakBytes,
    addedBytes: check.peakBytes - tsc.peakBytes,
  };
}

/**
 * Prints one size's numbers.
 * @param size - Measurement to print.
 * @param prefix - Text before the numbers.
 */
function printSize(size: SizeMeasurement, prefix = ""): void {
  console.log(
    `${prefix}${size.functions} functions: reload p95 ${size.reload.p95Ms.toFixed(1)} ms (median ${size.reload.medianMs.toFixed(1)} ms, first start ${size.reload.firstStartMs.toFixed(0)} ms${size.reload.settledAfterReadyMs === undefined ? "" : `, settled ${size.reload.settledAfterReadyMs.toFixed(0)} ms after it`}); ` +
      `check ${mebibytes(size.check.peakBytes)} vs tsc ${mebibytes(size.tsc.peakBytes)} (adds ${mebibytes(addedBytes(size))}, ${size.memoryRatio.toFixed(2)}×)` +
      (size.startBuild === undefined ? "" : `; ${startBuildLine(size.startBuild)}`),
  );
}

/**
 * Tells whether violations fail the run: with `--enforce`, a missed 100-function budget whose
 * metric `--advisory` does not list.
 * @param violations - Every missed budget.
 * @returns Process exit code.
 */
function enforce(violations: readonly BudgetViolation[]): number {
  if (!process.argv.includes("--enforce")) return 0;
  const advisory = option("--advisory", "")
    .split(",")
    .filter((metric) => metric !== "");
  return enforcedViolations(violations, advisory).length > 0 ? 1 : 0;
}

/**
 * Writes a report as formatted JSON.
 * @param path - Destination.
 * @param report - Report to write.
 */
function writeReport(path: string, report: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Report: ${path}`);
}

/**
 * Measures in the reference container and writes the checkout's and the baseline's reports.
 * @param output - Checkout report path.
 * @returns Process exit code.
 */
async function containerMain(output: string): Promise<number> {
  const forwarded = ["--sizes", "--saves", "--inject-delay-ms"].flatMap((name) =>
    process.argv.includes(name) ? [name, option(name, "")] : [],
  );
  const baselineRef = option("--baseline-ref", "");
  const ref = baselineRef === "previous-release" ? previousRelease(root) : baselineRef;
  const { checkout, baseline } = await runContainerMode({
    root,
    runs: Number(option("--runs", "3")),
    benchmarkArguments: forwarded,
    loadWaitMs: Number(option("--load-wait-s", "600")) * 1_000,
    ...(ref === "" ? {} : { baselineRef: ref }),
  });
  for (const report of [checkout, baseline]) {
    if (report === undefined) continue;
    for (const run of report.runs)
      for (const size of run.sizes) printSize(size, `${report.subject}, run ${run.run}: `);
    for (const size of report.sizes) printSize(size, `${report.subject}, median: `);
    for (const problem of report.problems) console.error(`Invalid: ${problem}`);
  }
  writeReport(output, checkout);
  if (baseline !== undefined)
    writeReport(
      resolve(option("--baseline-output", join(dirname(output), "previous-release.json"))),
      baseline,
    );
  for (const violation of checkout.violations) console.error(violation.message);
  if (!checkout.valid) return 1;
  return enforce(checkout.violations);
}

/**
 * Runs every size, writes the report and applies the budgets.
 * @returns Process exit code.
 */
async function main(): Promise<number> {
  const output = resolve(
    option("--output", join(root, "test-results/dev-loop-benchmark/report.json")),
  );
  if (process.argv.includes("--container")) return containerMain(output);
  const sizes = option("--sizes", DEV_LOOP_BUDGETS.map((budget) => budget.functions).join(","))
    .split(",")
    .map(Number);
  const appsRoot = resolve(
    option("--apps-root", join(root, "test-results/dev-loop-benchmark/apps")),
  );
  const host = benchmarkHost();
  const measured: SizeMeasurement[] = [];
  for (const functions of sizes) {
    const size = await measureSize(functions, appsRoot);
    printSize(size);
    measured.push(size);
  }
  const violations = budgetViolations(measured, host);
  // Inside the reference container the run also records the limits its control group shows.
  const readback =
    process.env.RELKIT_DEV_LOOP_CONTAINER === "1" ? { readback: readLimitReadback(root) } : {};
  const report: DevLoopReport = {
    protocol: "relkit.dev-loop-benchmark",
    version: 1,
    createdAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA ?? gitHead(),
    host,
    sizes: measured,
    budgets: DEV_LOOP_BUDGETS,
    violations,
    passed: violations.length === 0,
    ...readback,
  };
  writeReport(output, report);
  for (const violation of violations) console.error(violation.message);
  return enforce(violations);
}

/**
 * Reads the checked-out commit.
 * @returns Commit SHA, or undefined outside a Git checkout.
 */
function gitHead(): string | undefined {
  const result = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd: root });
  return result.exitCode === 0 ? result.stdout.toString().trim() : undefined;
}

if (import.meta.main) process.exit(await main());
