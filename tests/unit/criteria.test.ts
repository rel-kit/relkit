/** Checks the status block of the 1.0 criteria and the benchmarks page: values, hosts, dates, verdicts, and "no data" naming the job. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { devLoopBenchmarksFor } from "../../scripts/metrics/benchmarks-render.ts";
import { buildMetricsReport } from "../../scripts/metrics.ts";
import { readDevLoopReports, type DevLoopReports } from "../../scripts/metrics/criteria-inputs.ts";
import { criteriaRows, criteriaSnippetFor } from "../../scripts/metrics/criteria.ts";
import { MEASURED_BY, RUNNER_JOB } from "../../scripts/metrics/metric-support.ts";
import type { ContainerReport } from "../../scripts/dev-loop-benchmark/container.types.ts";

const root = resolve(import.meta.dir, "../..");
const fixtures = resolve(import.meta.dir, "../fixtures/metrics");
const read = (file: string): ContainerReport =>
  JSON.parse(readFileSync(join(fixtures, file), "utf8")) as ContainerReport;
const devLoop: DevLoopReports = {
  reference: read("dev-loop-reference.json"),
  runner: read("complete/dev-loop-benchmark.json"),
  runnerSource: "committed",
};

const none: DevLoopReports = {
  reference: undefined,
  runner: undefined,
  runnerSource: "committed",
};

const coverage = {
  problems: [],
  totals: {
    features: 3,
    tested: { bun: 2, node22: 3, node24: 3 },
    notOffered: { bun: 1, node22: 0, node24: 0 },
  },
};

const metrics = (inputs: string) =>
  buildMetricsReport(join(fixtures, inputs), "2026-11-05T12:00:00.000Z", undefined);

test("each criterion shows its value, host, date and verdict; the runner decides nothing", () => {
  const rows = criteriaRows({ metrics: metrics("complete"), devLoop, coverage });
  expect(rows.map((row): string => row.status)).toEqual([
    ...Array<string>(8).fill("Met"),
    "Does not decide",
    "Met",
    "Does not decide",
  ]);
  expect(rows[0]?.value).toBe("Of 3 features, Bun: 2 (1 not offered), Node 22: 3, Node 24: 3");
  expect(rows[7]).toEqual({
    criterion:
      "Save-to-serving p95 for a 100-function app, in the reference container: under 1000 ms",
    value: "610 ms",
    host: "Reference machine: Apple M1 Pro, 4 cores",
    measured: "2026-12-02",
    status: "Met",
  });
  expect(rows[8]?.value).toBe("1310 ms, over the limit");
  expect(rows[8]?.host).toContain("github-actions ubuntu24");
});

test("a criterion over its limit is not met, with its value and host", () => {
  const slow = { ...devLoop, reference: devLoop.runner };
  const row = criteriaRows({ metrics: metrics("complete"), devLoop: slow, coverage })[7];
  expect(row).toMatchObject({ value: "1310 ms", status: "Not met" });
  expect(row?.host).toContain("AMD EPYC 7763");
  const problems = { ...coverage, problems: ["Events has no test for node22"] };
  const uncovered = criteriaRows({ metrics: metrics("complete"), devLoop, coverage: problems })[0];
  expect(uncovered).toMatchObject({ status: "Not met" });
  expect(uncovered?.value).toContain("1 problem(s)");
});

test("a criterion without a report shows no data and names its job", () => {
  const rows = criteriaRows({ metrics: metrics("does-not-exist"), devLoop: none, coverage });
  const jobs = [
    MEASURED_BY["core-nightly"],
    MEASURED_BY["creation-success"],
    MEASURED_BY["creation-node"],
    MEASURED_BY["image-test"],
    MEASURED_BY["time-to-first-route"],
    MEASURED_BY["runtimes-http"],
    MEASURED_BY["reload-p95"],
    RUNNER_JOB,
    MEASURED_BY["check-memory"],
    RUNNER_JOB,
  ];
  expect(rows.slice(1).map((row): string[] => [row.value, row.status, row.measured])).toEqual(
    jobs.map((job) => ["No data", "No data", `By ${job}`]),
  );
  const invalid = { ...devLoop, reference: { ...devLoop.reference!, runs: [] } };
  const refused = criteriaRows({ metrics: metrics("complete"), devLoop: invalid, coverage })[7];
  expect(refused?.status).toBe("No data");
  const snippet = criteriaSnippetFor({
    metrics: metrics("does-not-exist"),
    devLoop: none,
    coverage,
  });
  expect(snippet).toContain("Of these 9 criteria: 1 met, 0 not met, 8 without data.");
});

test("the benchmarks page shows the limits and every run of both hosts", () => {
  const page = devLoopBenchmarksFor(devLoop);
  const [, reference, runner] = page.split(/^## /mu);
  for (const host of [reference!, runner!]) {
    expect(host).toContain(
      "4 CPUs on cores 0-3, 6144 MiB of memory without swap, and 100 MiB/s for reads and for writes",
    );
    for (const run of [1, 2, 3])
      for (const functions of [10, 100, 500]) expect(host).toContain(`| ${run} | ${functions} | `);
  }
  expect(reference).toContain("| 3 | 100 | 1200 ms | 220.0 MiB |");
  expect(reference).toContain("| 100 | 610 ms | under 1000 ms: met |");
  expect(runner).toContain("| 100 | 1310 ms | under 1000 ms: not met |");
  expect(runner).toContain("at most 260 MiB: not met");
});

test("the benchmarks page shows each size's start and build times with the two budgets", () => {
  const timed = (wallMs: number) => ({ wallMs });
  const startBuild = (startMs: number) => ({
    cases: {
      startUnchanged: timed(startMs),
      startChanged: timed(4_000),
      startEmpty: timed(5_000),
      buildUnchanged: timed(300),
      buildChanged: timed(3_000),
      buildEmpty: timed(3_500),
      checkUnchanged: timed(350),
    },
    startReused: true,
    buildReused: true,
    checkReused: true,
  });
  const reference = devLoop.reference!;
  const runs = reference.runs.map((run) => ({
    ...run,
    sizes: run.sizes.map((size) => ({
      ...size,
      startBuild: startBuild(size.functions === 500 ? 1_200 : 800),
    })),
  }));
  const commerce = {
    protocol: "relkit.dev-loop-commerce" as const,
    version: 1 as const,
    createdAt: "2026-12-15T00:00:00.000Z",
    commit: "2222222222222222222222222222222222222222",
    host: reference.host,
    runs: [],
    median: startBuild(1_500),
  };
  const page = devLoopBenchmarksFor({ ...devLoop, reference: { ...reference, runs }, commerce });
  const [, host, , example] = page.split(/^## /mu);
  expect(host).toContain(
    "| 100 | 800 ms | under 1000 ms: met | 4000 ms | 5000 ms | 300 ms | under 1000 ms: met | 3000 ms | 3500 ms | 350 ms |",
  );
  expect(host).toContain("| 500 | 1200 ms | under 1000 ms: not met | 4000 ms |");
  expect(host).toContain("| 800 ms | 300 ms |");
  expect(example).toContain(
    "| commerce | 1500 ms | 4000 ms | 5000 ms | 300 ms | 3000 ms | 3500 ms | 350 ms |",
  );
  expect(example).toContain("at commit `222222222222`");
});

test("a report that is not a container measurement is not rendered", () => {
  const native = { ...devLoop.reference!, version: 1 } as unknown as ContainerReport;
  const page = devLoopBenchmarksFor({ ...none, reference: native });
  expect(page).not.toContain("610 ms");
  expect(page).toContain("not measured in the reference container");
  expect(page).toContain(`No data. Measured by ${RUNNER_JOB}.`);
});

test("the committed reports are valid, and the CI report replaces only the runner's", () => {
  const committed = readDevLoopReports(root, {});
  expect(committed.reference?.host.runner).toBe("local");
  expect(committed.runner?.host.runner).toStartWith("github-actions");
  expect(devLoopBenchmarksFor(committed)).not.toContain("No data");
  const path = "tests/fixtures/metrics/complete/dev-loop-benchmark.json";
  const ci = readDevLoopReports(root, { RELKIT_DEV_LOOP_REPORT: path });
  expect(ci.runnerSource).toBe("ci");
  expect(ci.runner).toEqual(devLoop.runner!);
  expect(ci.reference).toEqual(committed.reference!);
  const outside = readDevLoopReports(root, { RELKIT_DEV_LOOP_REPORT: "../report.json" });
  expect(outside.runnerSource).toBe("committed");
});
