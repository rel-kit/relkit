/**
 * Turns recorded spans into the `--timings` report and its two presentations. Only finished
 * spans whose operation is a stage are printed, nested as `timings-tree` places them.
 * The time before the first span is the "load the CLI" stage, and "outside stages" is the total
 * minus the top-level stages, so the top-level lines and that line add up to the total. Every
 * number is rounded to whole milliseconds before that sum, so the printed values add up exactly.
 */
import { Array, Number as Num, pipe } from "effect";
import { TIMING_STAGES } from "./timings-stages.js";
import { placeStages } from "./timings-tree.js";
import type { PlacedStage, TimingSpan, TimingStageLine, TimingsReport } from "./timings.types.js";

/**
 * Builds the report for spans recorded up to one moment.
 * @param spans - Every recorded span, in start order.
 * @param total - Milliseconds from the origin to readiness or exit.
 * @returns Stage lines in start order, the outside time and the total.
 */
export function timingsReport(spans: readonly TimingSpan[], total: number): TimingsReport {
  const first = spans[0]?.start;
  const load: TimingStageLine[] =
    first === undefined || first <= 0
      ? []
      : [
          {
            name: "cli.load",
            label: TIMING_STAGES["cli.load"],
            start: 0,
            duration: Math.round(first),
            depth: 0,
          },
        ];
  const stages = [...load, ...Array.map(placeStages(spans), stageLine)];
  const topLevel = pipe(
    stages,
    Array.filter((stage) => stage.depth === 0),
    Array.map((stage) => stage.duration),
    Num.sumAll,
  );
  const rounded = Math.round(total);
  return { total: rounded, outside: Math.max(0, rounded - topLevel), stages };
}

/**
 * Formats the human table written to standard error.
 * @param report - Built report.
 * @returns Lines of the table, durations in whole milliseconds right-aligned.
 */
export function formatTimingsTable(report: TimingsReport): readonly string[] {
  const rows = [
    ...Array.map(report.stages, (stage) => ({
      label: `${"  ".repeat(stage.depth)}${stageText(stage)}`,
      duration: stage.duration,
    })),
    { label: "outside stages", duration: report.outside },
    { label: "total", duration: report.total },
  ];
  const width = Math.max(...Array.map(rows, (row) => row.label.length));
  const digits = Math.max(...Array.map(rows, (row) => String(row.duration).length));
  return [
    "timings",
    ...Array.map(
      rows,
      (row) => `  ${row.label.padEnd(width)}  ${String(row.duration).padStart(digits)} ms`,
    ),
  ];
}

/**
 * Formats the report as one JSON document.
 * @param report - Built report.
 * @returns A single line of JSON with every stage's name, label, start, duration and depth.
 */
export function formatTimingsJson(report: TimingsReport): string {
  return JSON.stringify({ timings: report });
}

/**
 * Projects a printed span onto its line.
 * @param stage - Finished stage span and its nesting among printed spans.
 * @returns The stage line.
 */
function stageLine({ span, depth }: PlacedStage): TimingStageLine {
  return {
    name: span.name,
    label: TIMING_STAGES[span.name],
    start: Math.round(span.start),
    duration: Math.round(span.duration),
    depth,
    ...(span.detail === undefined ? {} : { detail: span.detail }),
  };
}

/**
 * Writes a stage's label with its detail: in brackets, or after a label that ends in a colon,
 * such as `linked packages: 2, stamped`.
 * @param stage - One stage line.
 * @returns The text of the line, without its indent.
 */
function stageText(stage: TimingStageLine): string {
  if (!stage.detail) return stage.label;
  if (stage.label.endsWith(":")) return `${stage.label} ${stage.detail}`;
  return `${stage.label} (${stage.detail})`;
}
