/**
 * Turns the runs of one container measurement into the report the budget check judges. A
 * measurement is three runs; for each size every value is the median over the runs, so one
 * slow run does not decide the budget, and every run is kept in the report with its own
 * samples, limits and load. A run that was not valid makes the measurement invalid.
 */
import { addedBytes, budgetViolations, DEV_LOOP_BUDGETS } from "./budgets.js";
import { limitProblems, REFERENCE_LIMITS } from "./container-limits.js";
import { loadProblems, MAX_LOAD_PER_CPU } from "./host-load.js";
import { activityProblems } from "./host-activity.js";
import type { BenchmarkHost, SizeMeasurement } from "./benchmark.types.js";
import type { ContainerReport, ContainerRun, ContainerSetup } from "./container.types.js";

/** Runs in one measurement. */
export const MEASUREMENT_RUNS = 3;

/** Longest pause of the memory sampler, which samples every 20 ms, before a run is invalid. */
export const MAX_SAMPLE_GAP_MS = 1_000;

/**
 * Checks that memory was sampled without pauses in every size of a run.
 * @param sizes - The run's measurements.
 * @returns One sentence per command whose sampling paused or was not recorded.
 */
function samplingProblems(sizes: readonly SizeMeasurement[]): string[] {
  return sizes.flatMap((size) =>
    (["check", "tsc"] as const).flatMap((command) => {
      const gap = size[command].longestGapMs;
      if (gap === undefined)
        return [`Memory: ${size.functions} functions, ${command}: no sampling gap recorded.`];
      return gap > MAX_SAMPLE_GAP_MS
        ? [
            `Memory: ${size.functions} functions, ${command}: sampling paused for ${gap.toFixed(0)} ms, above ${MAX_SAMPLE_GAP_MS} ms.`,
          ]
        : [];
    }),
  );
}

/**
 * Computes a median.
 * @param values - Numbers in any order.
 * @returns The middle value, or the mean of the two middle values for an even count.
 */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[middle]!;
  return (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/**
 * Combines one size across runs.
 * @param measured - The size's measurement from each run.
 * @returns Medians of every value, with the samples of the run whose p95 is the median.
 */
function medianSize(measured: readonly SizeMeasurement[]): SizeMeasurement {
  const of = (pick: (size: SizeMeasurement) => number): number => median(measured.map(pick));
  const byP95 = [...measured].sort((left, right) => left.reload.p95Ms - right.reload.p95Ms);
  const middle = byP95[Math.floor((byP95.length - 1) / 2)]!;
  return {
    functions: middle.functions,
    reload: {
      samplesMs: middle.reload.samplesMs,
      medianMs: of((size) => size.reload.medianMs),
      p95Ms: of((size) => size.reload.p95Ms),
      maximumMs: of((size) => size.reload.maximumMs),
      firstStartMs: of((size) => size.reload.firstStartMs),
      ...(measured.every((size) => size.reload.settledAfterReadyMs !== undefined)
        ? { settledAfterReadyMs: of((size) => size.reload.settledAfterReadyMs ?? 0) }
        : {}),
    },
    check: {
      peakBytes: of((size) => size.check.peakBytes),
      durationMs: of((size) => size.check.durationMs),
      exitCode: Math.max(...measured.map((size) => size.check.exitCode)),
      // One run in which the compiler was not alone is enough to miss.
      compilerSamples: Math.max(...measured.map((size) => size.check.compilerSamples ?? 0)),
      overlapSamples: Math.max(...measured.map((size) => size.check.overlapSamples ?? 0)),
    },
    tsc: {
      peakBytes: of((size) => size.tsc.peakBytes),
      durationMs: of((size) => size.tsc.durationMs),
      exitCode: Math.max(...measured.map((size) => size.tsc.exitCode)),
    },
    memoryRatio: of((size) => size.memoryRatio),
    addedBytes: of(addedBytes),
  };
}

/**
 * Computes the median of every size over the runs.
 * @param runs - Runs of one measurement.
 * @returns One median measurement per size the first run measured, in its order.
 */
export function medianSizes(runs: readonly ContainerRun[]): SizeMeasurement[] {
  const sizes = runs[0]?.sizes ?? [];
  return sizes.map((first) =>
    medianSize(
      runs.flatMap((run) => run.sizes.filter((size) => size.functions === first.functions)),
    ),
  );
}

/**
 * Judges one run against the approved limits and the load rules, from its raw readback,
 * load and host activity, so a stored verdict is never trusted.
 * @param run - Run with its readback, its load before and the host's activity during it.
 * @returns Why the run is invalid; empty when it is valid.
 */
export function runProblems(
  run: Pick<ContainerRun, "readback" | "loadBefore" | "activity" | "sizes">,
): string[] {
  if (run.readback === undefined)
    return ["The run recorded no limits read back from its container."];
  return [
    ...limitProblems(REFERENCE_LIMITS, run.readback),
    ...loadProblems(run.loadBefore, MAX_LOAD_PER_CPU),
    ...(run.activity === undefined
      ? ["The run recorded no host activity during the run."]
      : activityProblems(run.activity)),
    ...samplingProblems(run.sizes),
  ];
}

/**
 * Judges a measurement: every run valid, and at least the runs a measurement needs.
 * @param runs - Runs of the measurement.
 * @returns Why the measurement is invalid, each run's problems prefixed with its number.
 */
export function measurementProblems(runs: readonly ContainerRun[]): string[] {
  const problems = runs.flatMap((run) =>
    runProblems(run).map((problem) => `Run ${run.run}: ${problem}`),
  );
  if (runs.length < MEASUREMENT_RUNS)
    problems.unshift(`A measurement is ${MEASUREMENT_RUNS} runs; this one has ${runs.length}.`);
  return problems;
}

/** Inputs of one measurement report. */
export interface MeasurementInput {
  readonly createdAt: string;
  readonly commit: string | undefined;
  readonly subject: string;
  readonly host: BenchmarkHost;
  readonly container: ContainerSetup;
  readonly runs: readonly ContainerRun[];
}

/**
 * Builds the measurement report and its verdicts.
 * @param input - Host, container setup and runs.
 * @returns The report, invalid when a run is invalid or runs are missing.
 */
export function measurementReport(input: MeasurementInput): ContainerReport {
  const problems = measurementProblems(input.runs);
  const sizes = medianSizes(input.runs);
  const violations = budgetViolations(sizes, input.host);
  return {
    protocol: "relkit.dev-loop-benchmark",
    version: 2,
    createdAt: input.createdAt,
    commit: input.commit,
    subject: input.subject,
    host: input.host,
    container: input.container,
    runs: input.runs,
    sizes,
    budgets: DEV_LOOP_BUDGETS,
    violations,
    passed: violations.length === 0,
    valid: problems.length === 0,
    problems,
  };
}
