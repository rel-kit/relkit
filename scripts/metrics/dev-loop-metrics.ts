/**
 * Evaluates the two development-loop metrics in the reference container. The reference machine's
 * report judges them; the GitHub runner's value is shown beside it and judges nothing.
 */
import { refusals } from "../check-dev-loop-budgets.js";
import { addedBytes } from "../dev-loop-benchmark/budgets.js";
import type { SizeMeasurement } from "../dev-loop-benchmark/benchmark.types.js";
import type { ContainerReport } from "../dev-loop-benchmark/container.types.js";
import { medianSizes } from "../dev-loop-benchmark/measurement.js";
import { missing, TARGETS } from "./metric-support.js";
import type { MetricResult, MetricStatus } from "./types.js";

type DevLoopMetricId = "reload-p95" | "check-memory";

/** How one metric is read from a size and judged. */
export interface DevLoopMetricSpec {
  readonly id: DevLoopMetricId;
  readonly name: string;
  readonly target: string;
  readonly read: (size: SizeMeasurement) => number;
  readonly holds: (value: number) => boolean;
  readonly unit: "ms" | "MiB";
}

const MIB = 1_048_576;

/** The two metrics of the 1.0 criteria. */
export const DEV_LOOP_METRICS: readonly DevLoopMetricSpec[] = [
  {
    id: "reload-p95",
    name: "Save-to-serving p95 for a 100-function app, in the reference container",
    target: `Under ${TARGETS.reloadP95Ms} ms`,
    read: (size) => size.reload.p95Ms,
    holds: (value) => value < TARGETS.reloadP95Ms,
    unit: "ms",
  },
  {
    id: "check-memory",
    name: "Peak memory `relkit check` adds to `tsc` for a 100-function app, in the reference container",
    target: `At most ${TARGETS.memoryAddedMib} MiB`,
    read: (size) => addedBytes(size) / MIB,
    holds: (value) => value <= TARGETS.memoryAddedMib,
    unit: "MiB",
  },
];

/** One host's value of one metric, or why there is none. */
export type DevLoopReading =
  | { readonly status: "no-data"; readonly reason: string }
  | {
      readonly status: Exclude<MetricStatus, "no-data">;
      readonly numeric: number;
      readonly value: string;
      readonly host: string;
      readonly measuredAt: string;
    };

/**
 * Names the machine a report was measured on.
 * @param report - Container report.
 * @returns CPU and cores, with the CI runner when one measured it.
 */
export function reportHost(report: ContainerReport): string {
  const { cpu, cpus, runner } = report.host;
  const machine = `${cpu ?? "unknown CPU"}, ${cpus} cores`;
  return runner === "local" ? machine : `${runner} (${machine})`;
}

/**
 * Reads one metric from a report, from its raw runs and against the current budget.
 * @param report - Container report, or undefined when there is none.
 * @param spec - Metric.
 * @returns The median of the runs, or why the report cannot be judged.
 */
export function devLoopReading(
  report: ContainerReport | undefined,
  spec: DevLoopMetricSpec,
): DevLoopReading {
  if (report === undefined) return { status: "no-data", reason: "No report was found." };
  const refused = refusals(report);
  if (refused.length > 0) return { status: "no-data", reason: refused.join(" ") };
  const size = medianSizes(report.runs).find(
    ({ functions }) => functions === TARGETS.sizeFunctions,
  );
  if (size === undefined)
    return { status: "no-data", reason: "The report has no 100-function size." };
  const measured = spec.read(size);
  return {
    status: spec.holds(measured) ? "met" : "not-met",
    numeric: Math.round(measured * 10) / 10,
    value: `${measured.toFixed(spec.unit === "ms" ? 0 : 1)} ${spec.unit}`,
    host: reportHost(report),
    measuredAt: report.createdAt,
  };
}

/**
 * Builds both metrics.
 * @param reference - The reference machine's report.
 * @param runner - The GitHub runner's report.
 * @returns Reload and memory, judged on the reference machine.
 */
export function devLoopMetrics(
  reference: ContainerReport | undefined,
  runner: ContainerReport | undefined,
): MetricResult[] {
  return DEV_LOOP_METRICS.map((spec): MetricResult => {
    const { id, name, target } = spec;
    const judged = devLoopReading(reference, spec);
    const beside = devLoopReading(runner, spec);
    const runnerText =
      beside.status === "no-data"
        ? ""
        : ` The GitHub runner, which does not judge it, measured ${beside.value}.`;
    if (judged.status === "no-data")
      return missing(
        id,
        name,
        target,
        `No valid reference measurement: ${judged.reason}${runnerText}`,
      );
    const { status, value, numeric, host, measuredAt } = judged;
    return {
      id,
      name,
      target,
      status,
      value,
      numeric,
      detail: `Median of three runs on the reference machine.${runnerText}`,
      host,
      measuredAt,
    };
  });
}
