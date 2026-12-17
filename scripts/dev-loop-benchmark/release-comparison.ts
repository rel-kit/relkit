/**
 * The regression check of release readiness (development-loop specification, "The shared
 * runner gets slower"). The previous release is measured in the same job, on the same
 * runner and in the same container as the checkout, because the runner label lands on CPU
 * models that differ by a factor of 1.7 (evidence/report.md, 1.1). The check fails when the
 * checkout's 100-function reload p95, `relkit check` peak memory, unchanged start or unchanged
 * build, each the median of three runs, is more than 15 percent above the release's. A value
 * the release's measurement does not have is not compared.
 */
import { mebibytes } from "./budgets.js";
import { medianSizes } from "./measurement.js";
import type { SizeMeasurement } from "./benchmark.types.js";
import type { ContainerReport } from "./container.types.js";

/** Largest allowed rise over the previous release, as a fraction. */
export const REGRESSION_TOLERANCE = 0.15;

/** Size the regression check compares. */
export const COMPARED_FUNCTIONS = 100;

/** Outcome of comparing the checkout with the previous release. */
export interface ReleaseComparison {
  /** False when the two reports cannot be compared; `failures` then says why. */
  readonly comparable: boolean;
  /** One line per value, with both values and the change. */
  readonly lines: readonly string[];
  /** One sentence per value that rose more than the tolerance, or why nothing was compared. */
  readonly failures: readonly string[];
}

/**
 * Compares the checkout with the previous release.
 * @param current - The checkout's measurement.
 * @param previous - The previous release's measurement from the same job.
 * @param tolerance - Largest allowed rise.
 * @returns Lines to print and the failures.
 */
export function compareWithRelease(
  current: ContainerReport,
  previous: ContainerReport,
  tolerance = REGRESSION_TOLERANCE,
): ReleaseComparison {
  const machine = (report: ContainerReport): string =>
    `${report.host.cpu ?? "unknown CPU"}, ${report.host.runner}`;
  if (machine(current) !== machine(previous))
    return {
      comparable: false,
      lines: [],
      failures: [
        `The previous release was measured on ${machine(previous)} and the checkout on ${machine(current)}; only a measurement on the same runner is compared.`,
      ],
    };
  const pick = (report: ContainerReport) =>
    medianSizes(report.runs).find((size) => size.functions === COMPARED_FUNCTIONS);
  const now = pick(current);
  const before = pick(previous);
  if (now === undefined || before === undefined)
    return {
      comparable: false,
      lines: [],
      failures: [`Both measurements need ${COMPARED_FUNCTIONS} functions to be compared.`],
    };
  const milliseconds = (value: number) => `${value.toFixed(1)} ms`;
  const startBuild = (
    name: string,
    pick: (cases: NonNullable<SizeMeasurement["startBuild"]>["cases"]) => number,
  ) =>
    now.startBuild === undefined || before.startBuild === undefined
      ? []
      : [
          {
            name,
            now: pick(now.startBuild.cases),
            before: pick(before.startBuild.cases),
            format: milliseconds,
          },
        ];
  const values = [
    {
      name: "reload p95",
      now: now.reload.p95Ms,
      before: before.reload.p95Ms,
      format: milliseconds,
    },
    {
      name: "relkit check peak memory",
      now: now.check.peakBytes,
      before: before.check.peakBytes,
      format: mebibytes,
    },
    ...startBuild("start with nothing changed", (cases) => cases.startUnchanged.wallMs),
    ...startBuild("build with nothing changed", (cases) => cases.buildUnchanged.wallMs),
  ];
  const lines: string[] = [];
  const failures: string[] = [];
  for (const value of values) {
    const change = value.now / value.before - 1;
    const line = `${COMPARED_FUNCTIONS} functions, ${value.name}: ${value.format(value.now)} at ${current.commit ?? "the checkout"} against ${value.format(value.before)} at ${previous.subject} (${change >= 0 ? "+" : ""}${(change * 100).toFixed(1)}%, limit +${(tolerance * 100).toFixed(0)}%).`;
    lines.push(line);
    if (change > tolerance) failures.push(line);
  }
  return { comparable: true, lines, failures };
}
