/**
 * The development-loop budget gate. Reads a measurement from the reference container
 * (`benchmark-dev-loop.ts --container`) and judges it from its raw runs, not from the
 * verdicts stored in the file: it refuses a report that was not measured in the container,
 * that has fewer than three runs, in which a run's limits were not enforced or the host was
 * busy, or in which a size has no start and build times or an unchanged start, build or check
 * missed the cache; otherwise it judges the median of the runs against the current budgets, and
 * prints every run. `scripts/tests/fixtures/dev-loop-injected-delay.json` is a measurement
 * whose 100-function reload was slowed on purpose and must fail it.
 *
 * The 100-function budgets block: missing one fails the check. The 10- and 500-function budgets
 * are reported as GitHub warning annotations. `--advisory` with a list of metrics makes those
 * metrics warnings at 100 functions too, and without a list it does so for every metric: release
 * readiness passes `--advisory reload-p95` while the CI runner does not meet that budget
 * (development-loop specification, "Budgets become blocking"), and `start-unchanged` and
 * `build-unchanged`, whose misses are published and never block a release ("Start and build
 * budgets are judged like the reload budgets"). A refused report always fails,
 * because nothing was measured that could be judged.
 *
 * With `--previous` it also compares the measurement with the previous release's, measured
 * in the same job, and fails when the 100-function reload, memory, unchanged start or unchanged
 * build rose more than 15 percent, in advisory mode too.
 *
 * Usage: bun scripts/check-dev-loop-budgets.ts --report <report.json>
 *   [--advisory [reload-p95,check-memory,check-processes,start-unchanged,build-unchanged]] [--previous <previous-release.json>]
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { addedBytes, budgetViolations, mebibytes } from "./dev-loop-benchmark/budgets.js";
import { measurementProblems, medianSizes } from "./dev-loop-benchmark/measurement.js";
import { startBuildLine } from "./dev-loop-benchmark/start-build-cases.js";
import { compareWithRelease } from "./dev-loop-benchmark/release-comparison.js";
import type { BudgetViolation, SizeMeasurement } from "./dev-loop-benchmark/benchmark.types.js";
import type { ContainerReport } from "./dev-loop-benchmark/container.types.js";

/**
 * Lists why a report cannot be judged.
 * @param report - Parsed report of any version.
 * @param checkout - The report measured the checkout, which must have cached start and build
 *   times; a previous release is judged without them.
 * @returns Reasons to refuse it; empty when it is a valid container measurement.
 */
export function refusals(report: ContainerReport, checkout = false): string[] {
  if (report.version !== 2 || !Array.isArray(report.runs) || report.container === undefined)
    return [
      "The report was not measured in the reference container (benchmark-dev-loop.ts --container); the budgets are judged only on such measurements.",
    ];
  return measurementProblems(report.runs, checkout);
}

/**
 * Formats one size's numbers.
 * @param size - Measurement.
 * @returns One line.
 */
function sizeLine(size: SizeMeasurement): string {
  const startBuild = size.startBuild === undefined ? "" : `; ${startBuildLine(size.startBuild)}`;
  return `${size.functions} functions: reload p95 ${size.reload.p95Ms.toFixed(1)} ms; check ${mebibytes(size.check.peakBytes)} vs tsc ${mebibytes(size.tsc.peakBytes)} (adds ${mebibytes(addedBytes(size))}, ${size.memoryRatio.toFixed(2)}×)${startBuild}`;
}

/**
 * Prints where and how a measurement was taken, and every run.
 * @param report - Container measurement.
 */
function printMeasurement(report: ContainerReport): void {
  const { host, container } = report;
  console.log(
    `Host: ${host.runner}, ${host.cpu ?? "unknown CPU"} (${host.cpus} cores), ${host.platform} ${host.arch}; measured: ${report.subject} at ${report.commit ?? "an unknown commit"}`,
  );
  if (container === undefined) return;
  const { limits } = container;
  console.log(
    `Container: ${container.image} on Docker ${container.engine.version} (${container.engine.os}, ${container.engine.cpus} CPUs); limits ${limits.cpus} CPUs on ${limits.cpuset}, ${mebibytes(limits.memoryBytes)} without swap, ${limits.diskBytesPerSecond / 1_048_576} MiB/s on ${container.device}`,
  );
  for (const run of report.runs) {
    const load = run.loadBefore;
    console.log(
      `Run ${run.run}: load before ${load.host.load1.toFixed(2)} on ${load.host.cpus} host CPUs, ${load.engine.load1.toFixed(2)} on ${load.engine.cpus} engine CPUs`,
    );
    for (const size of run.sizes) console.log(`  ${sizeLine(size)}`);
  }
}

/**
 * Reads a report file.
 * @param path - Report file.
 * @returns The parsed report.
 */
function readReport(path: string): ContainerReport {
  return JSON.parse(readFileSync(path, "utf8")) as ContainerReport;
}

/**
 * Prints the measurement and its verdict.
 * @param path - Report file.
 * @param advisory - Metrics whose 100-function budgets are warnings; true for all.
 * @param previousPath - The previous release's measurement, for the regression check.
 * @returns Exit code: 0 when every blocking budget holds, the report is valid and the checkout
 *   did not regress against the previous release.
 */
export function checkDevLoopBudgets(
  path: string,
  advisory: boolean | readonly string[] = false,
  previousPath?: string,
): number {
  const report = readReport(path);
  printMeasurement(report);
  const refused = refusals(report, true);
  if (refused.length > 0) {
    for (const reason of refused) console.error(`Refused: ${reason}`);
    console.error("The budgets were not judged: this measurement is not valid.");
    return 1;
  }
  const sizes = medianSizes(report.runs);
  for (const size of sizes) console.log(`Median of ${report.runs.length} runs, ${sizeLine(size)}`);
  const violations = budgetViolations(sizes, report.host);
  const blocks = ({ blocking, metric }: BudgetViolation): boolean =>
    blocking && advisory !== true && !(advisory || []).includes(metric);
  for (const violation of violations)
    console.error(`${blocks(violation) ? "" : "::warning::"}Budget missed: ${violation.message}`);
  const blocking = violations.filter(blocks).length;
  if (violations.length === 0) console.log("Every development-loop budget holds.");
  else if (blocking === 0)
    console.log(`${violations.length} budget(s) missed; none of them blocks.`);
  const regressed = previousPath === undefined ? 0 : compareRelease(report, previousPath);
  if (regressed > 0) return 1;
  return blocking === 0 ? 0 : 1;
}

/**
 * Runs the regression check against the previous release.
 * @param report - The checkout's valid measurement.
 * @param previousPath - The previous release's measurement.
 * @returns Number of failures.
 */
function compareRelease(report: ContainerReport, previousPath: string): number {
  const previous = readReport(previousPath);
  const refused = refusals(previous);
  for (const reason of refused) console.error(`Refused, previous release: ${reason}`);
  if (refused.length > 0) return refused.length;
  const comparison = compareWithRelease(report, previous);
  for (const line of comparison.lines) console.log(line);
  for (const failure of comparison.failures)
    console.error(`${comparison.comparable ? "Regression" : "Not compared"}: ${failure}`);
  if (comparison.failures.length === 0)
    console.log("Within 15 percent of the previous release on the same runner.");
  return comparison.failures.length;
}

if (import.meta.main) {
  const option = (name: string): string | undefined => {
    const index = process.argv.indexOf(name);
    return index < 0 ? undefined : process.argv[index + 1];
  };
  const report = option("--report");
  if (report === undefined) {
    console.error(
      "Usage: bun scripts/check-dev-loop-budgets.ts --report <report.json> [--advisory [metrics]] [--previous <report.json>]",
    );
    process.exit(2);
  }
  const previous = option("--previous");
  /** Reads the metrics after `--advisory`: none when it is absent, all when it names none. */
  const advisoryMetrics = (value: string | undefined): boolean | readonly string[] =>
    process.argv.includes("--advisory")
      ? value === undefined || value.startsWith("--") || value.split(",")
      : false;
  process.exit(
    checkDevLoopBudgets(
      resolve(report),
      advisoryMetrics(option("--advisory")),
      previous === undefined ? undefined : resolve(previous),
    ),
  );
}
