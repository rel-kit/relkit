/**
 * Holds the development-loop budgets from the development-loop specification and judges a
 * report against them. Pure: callers read and write reports; this module only compares
 * numbers and describes each violation with the measured value, limit and host.
 */
import type {
  BenchmarkHost,
  BudgetViolation,
  SizeBudget,
  SizeMeasurement,
} from "./benchmark.types.js";

/** Size whose budgets block a release; the others are reported (development-loop specification). */
export const BLOCKING_FUNCTIONS = 100;

/**
 * Save-to-serving p95 below 300 ms, 1 s and 2 s, and the memory `relkit check` may add to the
 * project's own `tsc`. The figures come from the container measurement recorded in the
 * meet-1-0-criteria change. A start and a build with nothing changed stay under 1 s at every
 * size (fast-start-and-build); the other start and build cases are published without a budget.
 */
export const DEV_LOOP_BUDGETS: readonly SizeBudget[] = Object.freeze([
  {
    functions: 10,
    reloadP95Ms: 300,
    memoryAddedMib: 260,
    startUnchangedMs: 1_000,
    buildUnchangedMs: 1_000,
  },
  {
    functions: 100,
    reloadP95Ms: 1_000,
    memoryAddedMib: 260,
    startUnchangedMs: 1_000,
    buildUnchangedMs: 1_000,
  },
  {
    functions: 500,
    reloadP95Ms: 2_000,
    memoryAddedMib: 150,
    startUnchangedMs: 1_000,
    buildUnchangedMs: 1_000,
  },
]);

/**
 * Lists every budget a set of measurements misses.
 * @param sizes - Measurements, normally one per budgeted size.
 * @param host - Host recorded in each message.
 * @param budgets - Limits to apply.
 * @returns Violations in budget order; empty when every budget holds.
 */
export function budgetViolations(
  sizes: readonly SizeMeasurement[],
  host: BenchmarkHost,
  budgets: readonly SizeBudget[] = DEV_LOOP_BUDGETS,
): BudgetViolation[] {
  const where = `${host.platform}/${host.arch}, ${host.cpu ?? "unknown CPU"}, ${host.runner}`;
  return budgets.flatMap((budget): BudgetViolation[] => {
    const blocking = budget.functions === BLOCKING_FUNCTIONS;
    const size = sizes.find((entry) => entry.functions === budget.functions);
    if (size === undefined)
      return [
        {
          functions: budget.functions,
          metric: "missing",
          measured: 0,
          limit: 0,
          blocking,
          message: `${budget.functions} functions: no measurement on ${where}.`,
        },
      ];
    const violations: BudgetViolation[] = [];
    if (!(size.reload.p95Ms < budget.reloadP95Ms))
      violations.push({
        functions: budget.functions,
        metric: "reload-p95",
        measured: size.reload.p95Ms,
        limit: budget.reloadP95Ms,
        blocking,
        message: `${budget.functions} functions: reload p95 ${size.reload.p95Ms.toFixed(1)} ms is not below ${budget.reloadP95Ms} ms on ${where}.`,
      });
    const addedMib = addedBytes(size) / MIB;
    if (!(addedMib <= budget.memoryAddedMib))
      violations.push({
        functions: budget.functions,
        metric: "check-memory",
        measured: addedMib,
        limit: budget.memoryAddedMib,
        blocking,
        message: `${budget.functions} functions: relkit check adds ${mebibytes(addedBytes(size))} to tsc (${mebibytes(size.check.peakBytes)} against ${mebibytes(size.tsc.peakBytes)}, ${size.memoryRatio.toFixed(2)}×), above ${budget.memoryAddedMib} MiB on ${where}.`,
      });
    const overlap = size.check.overlapSamples ?? 0;
    if (overlap > 0)
      violations.push({
        functions: budget.functions,
        metric: "check-processes",
        measured: overlap,
        limit: 0,
        blocking,
        message: `${budget.functions} functions: relkit check ran another of its processes beside tsc in ${overlap} of ${size.check.compilerSamples} samples on ${where}.`,
      });
    violations.push(...startBuildViolations({ size, budget, where }));
    return violations;
  });
}

/**
 * Judges the unchanged start and build of one size. A previous release measured without start
 * and build times is not judged on them; a checkout without them is refused before it is judged
 * (`startBuildProblems`).
 * @param judged - Measurement of one size, its limits, and the host for the message.
 * @returns A violation per unchanged case at or above its limit.
 */
function startBuildViolations(judged: {
  readonly size: SizeMeasurement;
  readonly budget: SizeBudget;
  readonly where: string;
}): BudgetViolation[] {
  const { size, budget, where } = judged;
  if (size.startBuild === undefined) return [];
  const cases = [
    ["start-unchanged", "start", size.startBuild.cases.startUnchanged, budget.startUnchangedMs],
    ["build-unchanged", "build", size.startBuild.cases.buildUnchanged, budget.buildUnchangedMs],
  ] as const;
  return cases
    .filter(([, , measured, limit]) => !(measured.wallMs < limit))
    .map(([metric, command, measured, limit]) => ({
      functions: budget.functions,
      metric,
      measured: measured.wallMs,
      limit,
      blocking: budget.functions === BLOCKING_FUNCTIONS,
      message: `${budget.functions} functions: relkit ${command} with nothing changed took ${measured.wallMs.toFixed(0)} ms, not below ${limit} ms on ${where}.`,
    }));
}

/**
 * Picks the violations that fail `benchmark-dev-loop.ts --enforce`: the blocking ones whose
 * metric is not listed as advisory.
 * @param violations - Every missed budget.
 * @param advisory - Metrics reported without failing, such as `start-unchanged`.
 * @returns The violations that fail the run.
 */
export function enforcedViolations(
  violations: readonly BudgetViolation[],
  advisory: readonly string[],
): BudgetViolation[] {
  return violations.filter(({ blocking, metric }) => blocking && !advisory.includes(metric));
}

/**
 * Reads the peak memory `relkit check` adds to the project's compiler.
 * @param size - Measurement of one size.
 * @returns Bytes; the median of the runs' differences when the measurement combines runs.
 */
export function addedBytes(size: SizeMeasurement): number {
  return size.addedBytes ?? size.check.peakBytes - size.tsc.peakBytes;
}

const MIB = 1_048_576;

/**
 * Formats bytes for messages.
 * @param bytes - Byte count.
 * @returns Mebibytes with one decimal.
 */
export function mebibytes(bytes: number): string {
  return `${(bytes / MIB).toFixed(1)} MiB`;
}
