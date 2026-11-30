/** Checks that a metric without a value names the CI job that measures it, and that the weekly run fails when its inputs hold a result the report shows without a value. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { buildMetricsReport } from "../../scripts/metrics.ts";
import { measuredMetrics, unreportedMetrics } from "../../scripts/metrics/coverage.ts";
import { MEASURED_BY } from "../../scripts/metrics/metric-support.ts";
import { readMetricInputs } from "../../scripts/metrics/read-inputs.ts";
import { readMetricsReport } from "../../scripts/metrics/render.ts";

const root = resolve(import.meta.dir, "../..");
const fixtures = resolve(import.meta.dir, "../fixtures/metrics");
const unreported = join(fixtures, "unreported");

async function check(report: string) {
  const child = Bun.spawn(
    [
      "bun",
      "scripts/metrics/coverage.ts",
      "--inputs",
      join(unreported, "inputs"),
      "--report",
      join(unreported, report),
    ],
    { cwd: root, stdout: "pipe", stderr: "pipe" },
  );
  const [stderr, code] = await Promise.all([new Response(child.stderr).text(), child.exited]);
  return { stderr, code };
}

test("a metric without a value names the CI job that measures it", () => {
  const report = buildMetricsReport(
    join(fixtures, "does-not-exist"),
    "2026-11-30T00:00:00Z",
    undefined,
  );
  const noData = report.metrics.filter((metric) => metric.status === "no-data");
  expect(noData).toHaveLength(8);
  for (const metric of noData)
    expect(metric.detail).toEndWith(`Measured by ${MEASURED_BY[metric.id]}.`);
  expect(report.metrics.find((metric) => metric.id === "creation-success")?.detail).toBe(
    "No creation canary result was found. Measured by the job `Create <template> on the latest Bun` of creation-canary.yml.",
  );
});

test("every job a metric names exists in its workflow", async () => {
  for (const job of new Set(Object.values(MEASURED_BY))) {
    const [, name, file] = /`(.+)` of (\S+\.yml)$/u.exec(job)!;
    const text = await readFile(resolve(root, ".github/workflows", file!), "utf8");
    const pattern = name!
      .replace("<template>", "${{ matrix.template }}")
      .replace("<runtime>", "${{ matrix.runtime }}");
    expect(text).toContain(`name: ${pattern}`);
  }
});

test("the fixture's creation canary result fails a report without it, naming the job", async () => {
  const without = await check("report-without-canary.json");
  expect(without.code).toBe(1);
  expect(without.stderr).toContain(
    "The inputs hold a result for creation-success, measured by the job `Create <template> on the latest Bun` of creation-canary.yml, but the report shows it without a value.",
  );
  const withIt = await check("report-with-canary.json");
  expect(withIt.code).toBe(0);
  expect(
    unreportedMetrics(
      readMetricInputs(join(unreported, "inputs")),
      readMetricsReport(join(unreported, "report-without-canary.json")),
    ),
  ).toEqual(["creation-success"]);
});

test("a stubbed walkthrough is not a measured result; a benchmark measures two metrics", () => {
  expect(measuredMetrics(readMetricInputs(join(fixtures, "partial")))).toEqual([
    "creation-success",
    "runtimes-http",
  ]);
  expect(measuredMetrics(readMetricInputs(join(fixtures, "complete")))).toEqual([
    "creation-success",
    "time-to-first-route",
    "time-to-railway",
    "runtimes-http",
    "reload-p95",
    "check-memory",
    "agent-eval-pass-rate",
    "outside-contributions",
  ]);
});

test("the weekly run checks the report against its inputs after building it", async () => {
  const workflow = Bun.YAML.parse(
    await readFile(resolve(root, ".github/workflows/metrics.yml"), "utf8"),
  ) as { jobs: { metrics: { steps: { run?: string }[] } } };
  const runs = workflow.jobs.metrics.steps.map((step) => step.run ?? "");
  const build = runs.findIndex((run) =>
    run.includes("bun scripts/metrics.ts --inputs metrics-inputs"),
  );
  const check = runs.findIndex((run) => run.includes("scripts/metrics/coverage.ts"));
  expect(runs[check]).toContain(
    "--inputs metrics-inputs --report test-results/metrics/metrics.json",
  );
  expect(check).toBeGreaterThan(build);
  expect(build).toBeGreaterThanOrEqual(0);
});
