/** Shared pieces of the metric evaluators: plan limits, duration formatting and the "no data" result. */
import { BLOCKING_FUNCTIONS, DEV_LOOP_BUDGETS } from "../dev-loop-benchmark/budgets.js";
import type { MetricResult } from "./types.js";

const devLoopBudget = DEV_LOOP_BUDGETS.find(({ functions }) => functions === BLOCKING_FUNCTIONS)!;

/** Plan limits the metrics compare against. */
export const TARGETS = {
  firstRouteSeconds: 300,
  railwaySeconds: 900,
  reloadP95Ms: devLoopBudget.reloadP95Ms,
  memoryAddedMib: devLoopBudget.memoryAddedMib,
  contributionsPerMonth: 10,
  sizeFunctions: BLOCKING_FUNCTIONS,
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

/** The GitHub runner's benchmark job, which measures beside the reference machine. */
export const RUNNER_JOB = "the job `Benchmark the development loop` of release-readiness.yml";

/** Host of the results only CI jobs write. */
export const CI_HOST = "GitHub Actions runner";

/** The CI job or release step that measures each metric, named as its workflow names it. */
export const MEASURED_BY: Record<MetricResult["id"], string> = {
  "creation-success": "the job `Create <template> on the latest Bun` of creation-canary.yml",
  "time-to-first-route": "the job `Create to first route` of walkthrough.yml",
  // The workflow that measured it is removed; the image test replaces this metric.
  "time-to-railway": "the Railway walkthrough, whose workflow is removed",
  "runtimes-http": "the job `Runtime HTTP suite` of core-runtimes.yml",
  "creation-node": "the job `Run <template> on Node <node>` of creation-canary.yml",
  "core-nightly": "the job `Core` of core-nightly.yml",
  "reload-p95": "the release step `Reference measurement` of RELEASE_CHECKLIST.md",
  "check-memory": "the release step `Reference measurement` of RELEASE_CHECKLIST.md",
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

/**
 * Finds when the last of several results was measured.
 * @param results - Results with a creation time.
 * @returns The latest time; undefined for none.
 */
export function latestTime(results: readonly { readonly createdAt: string }[]): string | undefined {
  return results
    .map((item) => item.createdAt)
    .sort()
    .at(-1);
}
