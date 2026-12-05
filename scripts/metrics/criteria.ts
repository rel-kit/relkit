/**
 * Renders the status of the 1.0 criteria on the versioning page. The rows come from the metrics
 * report, the development-loop reports of both hosts and the coverage check of the Core features;
 * a criterion no report holds a value for shows "No data" and names the job that measures it.
 */
import { TIER_1, type Tier1Runtime } from "../maturity-coverage.types.js";
import { coverageProblems, coverageTotals, type CoverageTotals } from "../maturity-coverage.js";
import { DEV_LOOP_METRICS, devLoopReading } from "./dev-loop-metrics.js";
import { readDevLoopReports, type DevLoopReports } from "./criteria-inputs.js";
import { MEASURED_BY, RUNNER_JOB } from "./metric-support.js";
import type { MetricId, MetricsReport } from "./types.js";

/** What the coverage check found. */
export interface CoverageStatus {
  readonly problems: readonly string[];
  readonly totals: CoverageTotals;
}

/** Everything the block is built from. */
export interface CriteriaInput {
  readonly metrics: MetricsReport;
  readonly devLoop: DevLoopReports;
  readonly coverage: CoverageStatus;
}

/** One line of the block. */
export interface CriterionRow {
  readonly criterion: string;
  readonly value: string;
  readonly host: string;
  readonly measured: string;
  readonly status: "Met" | "Not met" | "No data" | "Does not decide";
}

/** Criteria whose value is a metric, in the order of the page's list. */
const METRIC_CRITERIA: readonly (readonly [MetricId, string])[] = [
  ["core-nightly", "The Core features' tests pass on every Tier 1 runtime, nightly"],
  ["creation-success", "Every template is created on the latest Bun, nightly"],
  ["creation-node", "Every template is created and served on Node 22 and 24, nightly"],
  [
    "image-test",
    "A generated app's image runs jobs, events and schedules on Postgres, on Bun and Node",
  ],
  ["time-to-first-route", "A newcomer reaches a first route in under 5 minutes"],
  ["runtimes-http", "The HTTP test suite passes on Bun and Node"],
];

/** The runner's row under a development-loop criterion; it is not a criterion of its own. */
const RUNNER_ROW = "The same, on the GitHub runner";

const RUNTIME_NAMES: Record<Tier1Runtime, string> = {
  bun: "Bun",
  node22: "Node 22",
  node24: "Node 24",
};

const day = (time: string): string => time.slice(0, 10);

function coverageRow({ problems, totals }: CoverageStatus): CriterionRow {
  const counts = TIER_1.map((runtime) => {
    const none = totals.notOffered[runtime] ?? 0;
    const suffix = none === 0 ? "" : ` (${none} not offered)`;
    return `${RUNTIME_NAMES[runtime]}: ${totals.tested[runtime]}${suffix}`;
  });
  const missing = problems.length === 0 ? "" : `; ${problems.length} problem(s)`;
  return {
    criterion: "Every Core feature has tests on every Tier 1 runtime it offers",
    value: `Of ${totals.features} features, ${counts.join(", ")}${missing}`,
    host: "Coverage check of the repository",
    measured: "At every build of this page",
    status: problems.length === 0 ? "Met" : "Not met",
  };
}

function metricRow(metrics: MetricsReport, id: MetricId, criterion: string): CriterionRow {
  const metric = metrics.metrics.find((entry) => entry.id === id);
  if (metric === undefined || metric.status === "no-data")
    return noData(criterion, MEASURED_BY[id]);
  return {
    criterion,
    value: metric.value,
    host: metric.host ?? "Not recorded",
    measured: day(metric.measuredAt ?? metrics.createdAt),
    status: metric.status === "met" ? "Met" : "Not met",
  };
}

function noData(criterion: string, job: string): CriterionRow {
  return { criterion, value: "No data", host: "—", measured: `By ${job}`, status: "No data" };
}

function devLoopRows(reports: DevLoopReports): CriterionRow[] {
  return DEV_LOOP_METRICS.flatMap((spec): CriterionRow[] => {
    const criterion = `${spec.name}: ${spec.target.charAt(0).toLowerCase()}${spec.target.slice(1)}`;
    const judged = devLoopReading(reports.reference, spec);
    const beside = devLoopReading(reports.runner, spec);
    const limit = (held: boolean) => (held ? "within the limit" : "over the limit");
    return [
      judged.status === "no-data"
        ? noData(criterion, MEASURED_BY[spec.id])
        : {
            criterion,
            value: judged.value,
            host: `Reference machine: ${judged.host}`,
            measured: day(judged.measuredAt),
            status: judged.status === "met" ? "Met" : "Not met",
          },
      beside.status === "no-data"
        ? noData(RUNNER_ROW, RUNNER_JOB)
        : {
            criterion: RUNNER_ROW,
            value: `${beside.value}, ${limit(beside.status === "met")}`,
            host: beside.host,
            measured: day(beside.measuredAt),
            status: "Does not decide",
          },
    ];
  });
}

/**
 * Builds the rows.
 * @param input - Reports and the coverage check's result.
 * @returns One row per criterion, in the order of the page's list.
 */
export function criteriaRows(input: CriteriaInput): CriterionRow[] {
  return [
    coverageRow(input.coverage),
    ...METRIC_CRITERIA.map(([id, criterion]) => metricRow(input.metrics, id, criterion)),
    ...devLoopRows(input.devLoop),
  ];
}

/**
 * Renders the block.
 * @param input - Reports and the coverage check's result.
 * @returns MDX for `_snippets/generated/criteria.mdx`, before formatting.
 */
export function criteriaSnippetFor(input: CriteriaInput): string {
  const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ");
  const rows = criteriaRows(input);
  const decided = rows.filter(({ criterion }) => criterion !== RUNNER_ROW);
  const count = (status: CriterionRow["status"]) =>
    decided.filter((row) => row.status === status).length;
  return `{/* Generated by apps/docs/scripts/generate.ts from the metrics report, the development-loop reports and the coverage check. Do not edit. */}

| Criterion | Current value | Host | Measured | Status |
| --- | --- | --- | --- | --- |
${rows.map((row) => `| ${[row.criterion, row.value, row.host, row.measured, row.status].map(cell).join(" | ")} |`).join("\n")}

Of these ${decided.length} criteria: ${count("Met")} met, ${count("Not met")} not met, ${count("No data")} without data.
`;
}

/**
 * Renders the block for a checkout.
 * @param root - Repository root.
 * @param metrics - Metrics report the pages render.
 * @returns MDX, before formatting.
 */
export function criteriaSnippet(root: string, metrics: MetricsReport): string {
  return criteriaSnippetFor({
    metrics,
    devLoop: readDevLoopReports(root),
    coverage: { problems: coverageProblems({ root }), totals: coverageTotals() },
  });
}
