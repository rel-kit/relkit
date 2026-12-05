/**
 * Fails the weekly metrics run when its inputs hold a result for a metric that the report shows
 * without a value: a CI job measured the metric, and the report dropped it.
 *
 *   bun scripts/metrics/coverage.ts --inputs <directory of downloaded artifacts> --report <metrics.json>
 */
import { resolve } from "node:path";
import { readMetricInputs } from "./read-inputs.js";
import { readMetricsReport } from "./render.js";
import { MEASURED_BY } from "./metric-support.js";
import type { MetricId, MetricInputs, MetricsReport } from "./types.js";

/**
 * Lists the metrics the inputs hold a result for.
 * @param inputs - CI outputs found.
 * @returns Metric ids with at least one measured result; a stubbed walkthrough is not one,
 *   and the runner's benchmark is not one because the reference machine judges those metrics.
 */
export function measuredMetrics(inputs: MetricInputs): MetricId[] {
  const measured: MetricId[] = [];
  if (inputs.canary.length > 0) measured.push("creation-success");
  const live = (kind: string) =>
    inputs.walkthroughs.some((item) => item.kind === kind && item.outcome !== "stubbed");
  if (live("create-to-first-route")) measured.push("time-to-first-route");
  if (inputs.imageTest !== undefined) measured.push("image-test");
  if (inputs.runtimes.length > 0) measured.push("runtimes-http");
  if (inputs.nodeCanary.length > 0) measured.push("creation-node");
  if (inputs.coreNightly !== undefined) measured.push("core-nightly");
  if (inputs.agentEvals !== undefined) measured.push("agent-eval-pass-rate");
  if (inputs.contributions !== undefined) measured.push("outside-contributions");
  return measured;
}

/**
 * Lists the measured metrics the report shows without a value.
 * @param inputs - CI outputs the report was built from.
 * @param report - The report.
 * @returns Metric ids with a result in the inputs and `no-data` (or no row) in the report.
 */
export function unreportedMetrics(inputs: MetricInputs, report: MetricsReport): MetricId[] {
  const shown = new Map(report.metrics.map((metric) => [metric.id, metric.status]));
  return measuredMetrics(inputs).filter((id) => (shown.get(id) ?? "no-data") === "no-data");
}

function option(name: string): string {
  const index = process.argv.indexOf(`--${name}`);
  const value = index < 0 ? undefined : process.argv[index + 1];
  if (value === undefined || value.startsWith("--"))
    throw new Error(`--${name} <path> is required`);
  return resolve(value);
}

if (import.meta.main) {
  const missing = unreportedMetrics(
    readMetricInputs(option("inputs")),
    readMetricsReport(option("report")),
  );
  for (const id of missing)
    console.error(
      `::error::The inputs hold a result for ${id}, measured by ${MEASURED_BY[id]}, but the report shows it without a value.`,
    );
  if (missing.length > 0) process.exit(1);
  console.log("Every metric with a result in the inputs has a value in the report.");
}
