/** Shared pieces of the metric evaluators: plan limits, duration formatting and the "no data" result. */
import type { MetricResult } from "./types.js";

/** Plan limits the metrics compare against. */
export const TARGETS = {
  firstRouteSeconds: 300,
  railwaySeconds: 900,
  reloadP95Ms: 1000,
  memoryRatio: 1,
  contributionsPerMonth: 10,
  sizeFunctions: 100,
} as const;

export const NO_DATA = "no data";

/**
 * Formats a duration for people.
 * @param seconds - Whole seconds.
 * @returns For example `4 min 12 s`.
 */
export function duration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest === 0 ? "" : ` ${rest} s`}`;
}

/** The CI job that measures each metric, named as its workflow names it. */
export const MEASURED_BY: Record<MetricResult["id"], string> = {
  "creation-success": "the job `Create <template> on the latest Bun` of creation-canary.yml",
  "time-to-first-route": "the job `Create to first route` of walkthrough.yml",
  "time-to-railway":
    "the job `Deploy the api template to Railway on the <runtime> image` of railway-newcomer.yml",
  "runtimes-http": "the job `Runtime HTTP suite` of core-runtimes.yml",
  "reload-p95": "the job `Benchmark the development loop` of release-readiness.yml",
  "check-memory": "the job `Benchmark the development loop` of release-readiness.yml",
  "agent-eval-pass-rate": "the job `Agent evaluations` of release-readiness.yml",
  "outside-contributions": "the step `Count outside contributions` of metrics.yml",
  "published-packages": "the job `Build and publish the metrics report` of metrics.yml",
};

/**
 * Builds the result of a metric no CI job measured in the runs the report reads.
 * @param id - Metric.
 * @param name - Display name.
 * @param target - Plan target.
 * @param detail - Why there is no value.
 * @returns A `no-data` result whose detail names the job that measures the metric.
 */
export function missing(
  id: MetricResult["id"],
  name: string,
  target: string,
  detail: string,
): MetricResult {
  const source = `${detail} Measured by ${MEASURED_BY[id]}.`;
  return { id, name, target, status: "no-data", value: NO_DATA, numeric: null, detail: source };
}
