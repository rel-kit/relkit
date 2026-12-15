/**
 * Renders the benchmarks page's tables from the two measurements in the reference container: the
 * reference machine's, which decides, and the GitHub runner's, each with its reload and memory
 * table and its start and build table; then the commerce example's start and build row. Verdicts
 * are computed from the raw runs and the current budgets; a report that is not a valid container
 * measurement is not shown.
 */
import { refusals } from "../check-dev-loop-budgets.js";
import { addedBytes, DEV_LOOP_BUDGETS } from "../dev-loop-benchmark/budgets.js";
import type {
  CommerceReport,
  SizeMeasurement,
  StartBuildCase,
  StartBuildMeasurement,
} from "../dev-loop-benchmark/benchmark.types.js";
import type { ContainerReport } from "../dev-loop-benchmark/container.types.js";
import { medianSizes } from "../dev-loop-benchmark/measurement.js";
import { CHANGED_FILES, START_BUILD_CASES } from "../dev-loop-benchmark/start-build-cases.js";
import { readDevLoopReports, type DevLoopReports } from "./criteria-inputs.js";

const MIB = 1_048_576;
const mib = (bytes: number, digits = 0): string => `${(bytes / MIB).toFixed(digits)} MiB`;
const milliseconds = (value: number): string => `${value.toFixed(0)} ms`;
const verdict = (held: boolean): string => (held ? "met" : "not met");

/**
 * Renders one size's medians.
 * @param size - Median measurement.
 * @returns One table row.
 */
function sizeRow(size: SizeMeasurement): string {
  const budget = DEV_LOOP_BUDGETS.find(({ functions }) => functions === size.functions);
  const added = addedBytes(size);
  const reload =
    budget === undefined
      ? "—"
      : `under ${budget.reloadP95Ms} ms: ${verdict(size.reload.p95Ms < budget.reloadP95Ms)}`;
  const memory =
    budget === undefined
      ? "—"
      : `at most ${budget.memoryAddedMib} MiB: ${verdict(added / MIB <= budget.memoryAddedMib)}`;
  return `| ${size.functions} | ${milliseconds(size.reload.p95Ms)} | ${reload} | ${mib(size.check.peakBytes)} | ${mib(size.tsc.peakBytes)} | ${size.memoryRatio.toFixed(2)}× | ${mib(added, 1)} | ${memory} |`;
}

/** Heading of each case's column. */
const START_BUILD_HEADINGS: Readonly<Record<StartBuildCase, string>> = {
  startUnchanged: "Start, nothing changed",
  startChanged: `Start, ${CHANGED_FILES} files changed`,
  startEmpty: "Start, empty cache",
  buildUnchanged: "Build, nothing changed",
  buildChanged: `Build, ${CHANGED_FILES} files changed`,
  buildEmpty: "Build, empty cache",
  checkUnchanged: "`relkit check`, nothing changed",
};

/** The judged cases, and the budget shown beside each. */
const START_BUILD_BUDGETS: Partial<
  Readonly<Record<StartBuildCase, "startUnchangedMs" | "buildUnchangedMs">>
> = { startUnchanged: "startUnchangedMs", buildUnchanged: "buildUnchangedMs" };

/** Columns of the start and build table, one per case in `START_BUILD_CASES` order. */
const START_BUILD_COLUMNS = START_BUILD_CASES.map((name) => ({
  name,
  heading: START_BUILD_HEADINGS[name],
  budget: START_BUILD_BUDGETS[name],
}));

/**
 * Renders the start and build table's header.
 * @param first - Heading of the first column.
 * @param budgets - Whether the budget columns are shown.
 * @returns Header and separator lines.
 */
function startBuildHeader(first: string, budgets: boolean): string {
  const headings = [
    first,
    ...START_BUILD_COLUMNS.flatMap(({ heading, budget }) =>
      budgets && budget !== undefined ? [heading, "Budget"] : [heading],
    ),
  ];
  return `| ${headings.join(" | ")} |\n| ${headings.map(() => "---").join(" | ")} |`;
}

/**
 * Renders one row of start and build times.
 * @param row - First cell, median times, and the size whose budgets apply (undefined for a row
 *   without budgets).
 * @returns One table row.
 */
function startBuildRow(row: {
  readonly first: string;
  readonly measured: StartBuildMeasurement;
  readonly functions: number | undefined;
}): string {
  const { first, measured, functions } = row;
  const budget = DEV_LOOP_BUDGETS.find((entry) => entry.functions === functions);
  const cells = START_BUILD_COLUMNS.flatMap(({ name, budget: limit }) => {
    const wallMs = measured.cases[name].wallMs;
    if (functions === undefined || limit === undefined) return [milliseconds(wallMs)];
    const value = budget?.[limit];
    return [
      milliseconds(wallMs),
      value === undefined ? "—" : `under ${value} ms: ${verdict(wallMs < value)}`,
    ];
  });
  return `| ${[first, ...cells].join(" | ")} |`;
}

/**
 * Renders a host's start and build table.
 * @param sizes - Median measurements.
 * @returns Markdown; a sentence when the report has no start and build times.
 */
function startBuildTable(sizes: readonly SizeMeasurement[]): string {
  const rows = sizes
    .filter(
      (size): size is SizeMeasurement & { readonly startBuild: StartBuildMeasurement } =>
        size.startBuild !== undefined,
    )
    .map((size) =>
      startBuildRow({
        first: String(size.functions),
        measured: size.startBuild,
        functions: size.functions,
      }),
    );
  if (rows.length === 0) return "Start and build times: not in this report.";
  return `Start and build, the median of the same runs:

${startBuildHeader("Functions", true)}
${rows.join("\n")}`;
}

/**
 * Renders the commerce example's section.
 * @param report - The commerce row, if measured.
 * @returns Markdown.
 */
function commerceSection(report: CommerceReport | undefined): string {
  const title = "## Commerce example";
  if (report === undefined)
    return `${title}\n\nNo data. Measured by \`bun scripts/dev-loop-benchmark/commerce-measure.ts\`.`;
  const { host } = report;
  const commit = report.commit === undefined ? "" : ` at commit \`${report.commit.slice(0, 12)}\``;
  return `${title}

Measured ${report.createdAt.slice(0, 10)}${commit} on ${host.cpu ?? "unknown CPU"} (${host.cpus} cores, ${mib(host.memoryBytes)}), ${host.platform} ${host.os} ${host.arch}, outside the container, with the example's local defaults. The median of ${report.runs.length} runs:

${startBuildHeader("App", false)}
${startBuildRow({ first: "commerce", measured: report.median, functions: undefined })}`;
}

/**
 * Renders every run of a measurement.
 * @param report - Valid container report.
 * @returns One table row per run and size.
 */
function runRows(report: ContainerReport): string[] {
  const unchanged = (size: SizeMeasurement, name: StartBuildCase): string =>
    size.startBuild === undefined ? "—" : milliseconds(size.startBuild.cases[name].wallMs);
  return report.runs.flatMap((run) =>
    run.sizes.map(
      (size) =>
        `| ${run.run} | ${size.functions} | ${milliseconds(size.reload.p95Ms)} | ${mib(addedBytes(size), 1)} | ${run.activity.otherCpus.toFixed(2)} of ${run.activity.machineCpus} CPUs | ${unchanged(size, "startUnchanged")} | ${unchanged(size, "buildUnchanged")} |`,
    ),
  );
}

/**
 * Renders one host's section.
 * @param title - Section heading.
 * @param report - The host's report.
 * @param job - What measures it, named when there is no valid report.
 * @returns Markdown.
 */
function section(title: string, report: ContainerReport | undefined, job: string): string {
  if (report === undefined) return `## ${title}\n\nNo data. Measured by ${job}.`;
  const refused = refusals(report);
  if (refused.length > 0)
    return `## ${title}\n\nNo data: the latest report is not a valid measurement. ${refused.join(" ")} Measured by ${job}.`;
  const { host, container } = report;
  const { limits } = container;
  const commit = report.commit === undefined ? "" : ` at commit \`${report.commit.slice(0, 12)}\``;
  const machine = host.runner === "local" ? "" : `${host.runner}, `;
  return `## ${title}

Measured ${report.createdAt.slice(0, 10)}${commit} on ${machine}${host.cpu ?? "unknown CPU"} (${host.cpus} cores, ${mib(host.memoryBytes)}), ${host.platform} ${host.os} ${host.arch}, Docker ${container.engine.version} on ${container.engine.os}.

Every run read these limits back from its own control group: ${limits.cpus} CPUs on cores ${limits.cpuset}, ${mib(limits.memoryBytes)} of memory without swap, and ${mib(limits.diskBytesPerSecond)}/s for reads and for writes on \`${container.device}\`.

The median of ${report.runs.length} runs:

| Functions | Reload p95 | Budget | \`relkit check\` peak | \`tsc\` peak | Ratio | Added | Budget |
| --- | --- | --- | --- | --- | --- | --- | --- |
${medianSizes(report.runs).map(sizeRow).join("\n")}

${startBuildTable(medianSizes(report.runs))}

Each run:

| Run | Functions | Reload p95 | Added memory | Other work on the host | Start, nothing changed | Build, nothing changed |
| --- | --- | --- | --- | --- | --- | --- |
${runRows(report).join("\n")}`;
}

/**
 * Renders both hosts' sections.
 * @param reports - Reference machine's and GitHub runner's reports.
 * @returns MDX, before formatting.
 */
export function devLoopBenchmarksFor(reports: DevLoopReports): string {
  const runnerOrigin =
    reports.runnerSource === "ci"
      ? "the release-readiness benchmark report"
      : "data/dev-loop-runner.json";
  return `{/* Generated by apps/docs/scripts/generate.ts from data/dev-loop-reference.json, ${runnerOrigin} and data/dev-loop-commerce.json. Do not edit. */}

${section("Reference machine", reports.reference, "the release step `Reference measurement` of RELEASE_CHECKLIST.md")}

${section("GitHub runner", reports.runner, "the job `Benchmark the development loop` of release-readiness.yml")}

${commerceSection(reports.commerce)}
`;
}

/**
 * Renders the page's tables for a checkout.
 * @param root - Repository root.
 * @returns MDX for `_snippets/generated/dev-loop-benchmarks.mdx`.
 */
export function devLoopBenchmarksSnippet(root: string): string {
  return devLoopBenchmarksFor(readDevLoopReports(root));
}
