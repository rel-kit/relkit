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
 * meet-1-0-criteria change.
 */
export const DEV_LOOP_BUDGETS: readonly SizeBudget[] = Object.freeze([
  { functions: 10, reloadP95Ms: 300, memoryAddedMib: 300 },
  { functions: 100, reloadP95Ms: 1_000, memoryAddedMib: 300 },
  { functions: 500, reloadP95Ms: 2_000, memoryAddedMib: 300 },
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
    return violations;
  });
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
