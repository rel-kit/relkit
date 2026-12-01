/**
 * The development-loop budget gate. Reads a measurement from the reference container
 * (`benchmark-dev-loop.ts --container`) and judges it from its raw runs, not from the
 * verdicts stored in the file: it refuses a report that was not measured in the container,
 * that has fewer than three runs, or in which a run's limits were not enforced or the host
 * was busy; otherwise it judges the median of the runs against the current budgets, and
 * prints every run. `scripts/tests/fixtures/dev-loop-injected-delay.json` is a measurement
 * whose 100-function reload was slowed on purpose and must fail it.
 *
 * With `--advisory` a missed budget is a GitHub warning annotation and the exit code stays 0:
 * release readiness runs it that way while the CI runner does not meet the budgets yet
 * (development-loop specification, "Budgets become blocking"). A refused report fails also
 * in advisory mode, because nothing was measured that could be judged.
 *
 * With `--previous` it also compares the measurement with the previous release's, measured
 * in the same job, and fails when the 100-function reload or memory rose more than 15
 * percent, in advisory mode too.
 *
 * Usage: bun scripts/check-dev-loop-budgets.ts --report <report.json> [--advisory]
 *   [--previous <previous-release.json>]
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { budgetViolations, mebibytes } from "./dev-loop-benchmark/budgets.js";
import { measurementProblems, medianSizes } from "./dev-loop-benchmark/measurement.js";
import { compareWithRelease } from "./dev-loop-benchmark/release-comparison.js";
import type { SizeMeasurement } from "./dev-loop-benchmark/benchmark.types.js";
import type { ContainerReport } from "./dev-loop-benchmark/container.types.js";

/**
 * Lists why a report cannot be judged.
 * @param report - Parsed report of any version.
 * @returns Reasons to refuse it; empty when it is a valid container measurement.
 */
export function refusals(report: ContainerReport): string[] {
  if (report.version !== 2 || !Array.isArray(report.runs) || report.container === undefined)
    return [
      "The report was not measured in the reference container (benchmark-dev-loop.ts --container); the budgets are judged only on such measurements.",
    ];
  return measurementProblems(report.runs);
}

/**
 * Formats one size's numbers.
 * @param size - Measurement.
 * @returns One line.
 */
function sizeLine(size: SizeMeasurement): string {
  return `${size.functions} functions: reload p95 ${size.reload.p95Ms.toFixed(1)} ms; check ${mebibytes(size.check.peakBytes)} vs tsc ${mebibytes(size.tsc.peakBytes)} (${size.memoryRatio.toFixed(2)}×)`;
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
 * @param advisory - Report missed budgets as warnings and exit 0.
 * @param previousPath - The previous release's measurement, for the regression check.
 * @returns Exit code: 0 when every budget holds, or always in advisory mode unless the
 *   report is refused or the checkout regressed against the previous release.
 */
export function checkDevLoopBudgets(path: string, advisory = false, previousPath?: string): number {
  const report = readReport(path);
  printMeasurement(report);
  const refused = refusals(report);
  if (refused.length > 0) {
    for (const reason of refused) console.error(`Refused: ${reason}`);
    console.error("The budgets were not judged: this measurement is not valid.");
    return 1;
  }
  const sizes = medianSizes(report.runs);
  for (const size of sizes) console.log(`Median of ${report.runs.length} runs, ${sizeLine(size)}`);
  const violations = budgetViolations(sizes, report.host);
  for (const violation of violations)
    console.error(`${advisory ? "::warning::" : ""}Budget missed: ${violation.message}`);
  if (violations.length === 0) console.log("Every development-loop budget holds.");
  else if (advisory) console.log(`${violations.length} budget(s) missed; advisory mode exits 0.`);
  const regressed = previousPath === undefined ? 0 : compareRelease(report, previousPath);
  if (regressed > 0) return 1;
  return violations.length === 0 || advisory ? 0 : 1;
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
      "Usage: bun scripts/check-dev-loop-budgets.ts --report <report.json> [--advisory] [--previous <report.json>]",
    );
    process.exit(2);
  }
  const previous = option("--previous");
  process.exit(
    checkDevLoopBudgets(
      resolve(report),
      process.argv.includes("--advisory"),
      previous === undefined ? undefined : resolve(previous),
    ),
  );
}
