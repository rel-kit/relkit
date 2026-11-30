/**
 * Compares a new metrics report with the data the metrics page renders, and writes the body of the
 * pull request that refreshes the page. A metric counts as changed when it is new, when its status
 * changes, or when its measured value moves by more than ten percent.
 */
import { metricsMarkdown } from "./render.js";
import type { MetricResult, MetricsReport, MetricStatus } from "./types.js";

/** A value that moves by more than this share of the page's value is a change. */
export const VALUE_THRESHOLD = 0.1;

/** One metric that differs between the page and the report. */
export interface MetricChange {
  readonly id: MetricResult["id"];
  readonly name: string;
  readonly reason: "new" | "status" | "value";
  readonly before: Pick<MetricResult, "status" | "value" | "numeric"> | undefined;
  readonly after: Pick<MetricResult, "status" | "value" | "numeric" | "target">;
}

const STATUS: Record<MetricStatus, string> = {
  met: "met",
  "not-met": "not met",
  "no-data": "no data",
};

/**
 * Tells whether a measured value moved by more than the threshold.
 * @param before - Value on the page.
 * @param after - Value in the report.
 * @returns True when both are numbers and they differ by more than ten percent of the page value.
 */
export function movedBeyondThreshold(before: number | null, after: number | null): boolean {
  if (before === null || after === null) return false;
  if (before === 0) return after !== 0;
  return Math.abs(after - before) / Math.abs(before) > VALUE_THRESHOLD;
}

/**
 * Lists the metrics whose status or value changed.
 * @param page - Report the metrics page renders (`apps/docs/data/metrics.json`).
 * @param report - Report the weekly run built.
 * @returns One change per differing metric, in the report's order; empty when the page is current.
 */
export function metricChanges(page: MetricsReport, report: MetricsReport): MetricChange[] {
  const before = new Map(page.metrics.map((metric) => [metric.id, metric]));
  const changes: MetricChange[] = [];
  for (const metric of report.metrics) {
    const old = before.get(metric.id);
    const after = {
      status: metric.status,
      value: metric.value,
      numeric: metric.numeric,
      target: metric.target,
    };
    const reason =
      old === undefined
        ? "new"
        : old.status !== metric.status
          ? "status"
          : movedBeyondThreshold(old.numeric, metric.numeric)
            ? "value"
            : undefined;
    if (reason === undefined) continue;
    changes.push({
      id: metric.id,
      name: metric.name,
      reason,
      before:
        old === undefined
          ? undefined
          : { status: old.status, value: old.value, numeric: old.numeric },
      after,
    });
  }
  return changes;
}

function changeLine(change: MetricChange): string {
  const now = `${change.after.value} (${STATUS[change.after.status]})`;
  if (change.before === undefined) return `- ${change.name}: ${now}, new on the page.`;
  return `- ${change.name}: ${now}, was ${change.before.value} (${STATUS[change.before.status]}).`;
}

/** Title of the one metrics pull request. */
export const PULL_REQUEST_TITLE = "docs(metrics): refresh the metrics page from the weekly report";

/**
 * Writes the pull request body.
 * @param report - Report the weekly run built.
 * @param changes - Changes from {@link metricChanges}.
 * @param runUrl - Link to the run that built the report, when known.
 * @returns Markdown listing the changes, the targets that are not met, and the whole table.
 */
export function pullRequestBody(
  report: MetricsReport,
  changes: readonly MetricChange[],
  runUrl: string | undefined,
): string {
  const unmet = report.metrics.filter((metric) => metric.status === "not-met");
  const noData = report.metrics.filter((metric) => metric.status === "no-data");
  const source =
    runUrl === undefined ? "the weekly metrics run" : `[the weekly metrics run](${runUrl})`;
  const sections = [
    `This pull request updates \`apps/docs/data/metrics.json\` and the generated metrics page from the report that ${source} built on ${report.createdAt.slice(0, 10)}. Merge it before versioning a release, so the release publishes current numbers.`,
    `## What changed\n\n${changes.map(changeLine).join("\n")}`,
    `## Targets not met\n\n${
      unmet.length === 0
        ? "Every metric with data meets its target."
        : unmet
            .map((metric) => `- ${metric.name}: ${metric.value}, target ${metric.target}.`)
            .join("\n")
    }`,
  ];
  if (noData.length > 0)
    sections.push(
      `## No data\n\n${noData.map((metric) => `- ${metric.name}: ${metric.detail}`).join("\n")}`,
    );
  sections.push(`## The report\n\n${metricsMarkdown(report)}`);
  return `${sections.join("\n\n")}\n`;
}
