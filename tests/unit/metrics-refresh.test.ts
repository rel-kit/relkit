/** Checks the weekly metrics refresh: what counts as a change, the pull request text, and opening or updating the one pull request. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  metricChanges,
  movedBeyondThreshold,
  pullRequestBody,
} from "../../scripts/metrics/compare.ts";
import {
  applyRefresh,
  CRITERIA_FILE,
  DATA_FILE,
  METRICS_BRANCH,
  refreshPlan,
  SNIPPET_FILE,
  type Run,
} from "../../scripts/metrics/refresh-pr.ts";
import type { MetricResult, MetricsReport } from "../../scripts/metrics/types.ts";

const root = resolve(import.meta.dir, "../..");

function metric(id: MetricResult["id"], fields: Partial<MetricResult>): MetricResult {
  return {
    id,
    name: id,
    target: "a target",
    status: "met",
    value: "1",
    numeric: 1,
    detail: "detail",
    ...fields,
  };
}

function report(metrics: MetricResult[], createdAt = "2026-11-23T16:30:28.415Z"): MetricsReport {
  return { protocol: "relkit.metrics", version: 1, createdAt, commit: undefined, metrics };
}

const page = report([
  metric("reload-p95", { status: "not-met", value: "2415 ms", numeric: 2415 }),
  metric("time-to-first-route", { value: "13 s", numeric: 13 }),
  metric("image-test", { status: "no-data", value: "no data", numeric: null }),
]);

test("a value that moves by ten percent or less is not a change", () => {
  expect(movedBeyondThreshold(100, 110)).toBe(false);
  expect(movedBeyondThreshold(100, 90)).toBe(false);
  expect(movedBeyondThreshold(100, 110.5)).toBe(true);
  expect(movedBeyondThreshold(100, 89)).toBe(true);
  expect(movedBeyondThreshold(0, 1)).toBe(true);
  expect(movedBeyondThreshold(null, 5)).toBe(false);
  expect(metricChanges(page, page)).toEqual([]);
  const small = report([
    metric("reload-p95", { status: "not-met", value: "2600 ms", numeric: 2600 }),
    page.metrics[1]!,
    page.metrics[2]!,
  ]);
  expect(metricChanges(page, small)).toEqual([]);
});

test("a status change, a value beyond ten percent and a new metric are changes", () => {
  const next = report([
    metric("reload-p95", { status: "not-met", value: "2700 ms", numeric: 2700 }),
    metric("time-to-first-route", { status: "not-met", value: "13 s", numeric: 13 }),
    page.metrics[2]!,
    metric("outside-contributions", { status: "not-met", value: "1 in 30 days", numeric: 1 }),
  ]);
  expect(metricChanges(page, next).map((change) => [change.id, change.reason])).toEqual([
    ["reload-p95", "value"],
    ["time-to-first-route", "status"],
    ["outside-contributions", "new"],
  ]);
});

test("the pull request body shows the report's values and the targets that are not met", () => {
  const next = report([
    metric("reload-p95", {
      name: "Reload p95",
      status: "not-met",
      value: "2700 ms",
      numeric: 2700,
      target: "Under 1000 ms",
    }),
    page.metrics[1]!,
    metric("image-test", {
      name: "Image test",
      status: "no-data",
      value: "no data",
      numeric: null,
      detail: "Measured by the Image test job.",
    }),
  ]);
  const body = pullRequestBody(next, metricChanges(page, next), "https://example.test/run/1");
  expect(body).toContain("- Reload p95: 2700 ms (not met), was 2415 ms (not met).");
  expect(body).toContain("## Targets not met\n\n- Reload p95: 2700 ms, target Under 1000 ms.");
  expect(body).toContain("- Image test: Measured by the Image test job.");
  expect(body).toContain("| Reload p95 | 2700 ms | Under 1000 ms | Not met |");
  expect(body).toContain("[the weekly metrics run](https://example.test/run/1)");
});

test("an unchanged report writes nothing and runs nothing", async () => {
  const plan = await refreshPlan(page, page, undefined);
  const commands: string[] = [];
  const outcome = await applyRefresh(
    plan,
    async (command) => (commands.push(command), ""),
    async () => {},
    "origin",
  );
  expect(plan.files).toEqual([]);
  expect(outcome).toEqual({ action: "none", pullRequest: undefined });
  expect(commands).toEqual([]);
});

/** Records commands; the lookup answers `open`, `gh pr create` answers a URL. */
function recorder(open: string): { run: Run; calls: { line: string; input?: string }[] } {
  const calls: { line: string; input?: string }[] = [];
  const run: Run = async (command, args, input) => {
    calls.push({
      line: [command, ...args].join(" "),
      ...(input === undefined ? {} : { input }),
    });
    if (args[1] === "list") return open;
    return args[1] === "create" ? "https://github.com/rel-kit/relkit/pull/321\n" : "";
  };
  return { run, calls };
}

test("a changed report opens one pull request with the data file and the generated page", async () => {
  const next = report([metric("reload-p95", { status: "met", value: "900 ms", numeric: 900 })]);
  const plan = await refreshPlan(page, next, undefined);
  expect(plan.files.map((file) => file.path)).toEqual([DATA_FILE, SNIPPET_FILE, CRITERIA_FILE]);
  expect(JSON.parse(plan.files[0]!.content)).toEqual(next);
  expect(plan.files[1]!.content).toContain("| 900 ms");
  const written: string[] = [];
  const { run, calls } = recorder("");
  const outcome = await applyRefresh(plan, run, async (path) => void written.push(path), "origin");
  expect(outcome).toEqual({ action: "opened", pullRequest: 321 });
  expect(written).toEqual([DATA_FILE, SNIPPET_FILE, CRITERIA_FILE]);
  expect(calls.map((call) => call.line.split(" ").slice(0, 3).join(" "))).toEqual([
    "git switch --force-create",
    "git add apps/docs/data/metrics.json",
    "git commit --message",
    "git push --force",
    "gh pr list",
    "gh pr create",
  ]);
  expect(calls[3]!.line).toBe(`git push --force origin HEAD:refs/heads/${METRICS_BRANCH}`);
  expect(calls.at(-1)!.input).toBe(plan.body);
});

test("an open metrics pull request is updated instead of opening a second one", async () => {
  const next = report([metric("reload-p95", { status: "met", value: "900 ms", numeric: 900 })]);
  const plan = await refreshPlan(page, next, undefined);
  const { run, calls } = recorder("57\n");
  const outcome = await applyRefresh(plan, run, async () => {}, "origin");
  expect(outcome).toEqual({ action: "updated", pullRequest: 57 });
  expect(calls.some((call) => call.line.startsWith("gh pr create"))).toBe(false);
  expect(calls.at(-1)!.line).toStartWith("gh pr edit 57 --title");
  expect(calls.at(-1)!.input).toBe(plan.body);
});

test("the generated page matches what the docs generator writes for the checked-in data", async () => {
  const data = JSON.parse(await readFile(resolve(root, DATA_FILE), "utf8")) as MetricsReport;
  const changed = report([]);
  const plan = await refreshPlan(changed, data, undefined);
  expect(plan.files[1]!.content).toBe(await readFile(resolve(root, SNIPPET_FILE), "utf8"));
  expect(plan.files[2]!.content).toBe(await readFile(resolve(root, CRITERIA_FILE), "utf8"));
});

test("the weekly metrics run proposes the refreshed page with the release app's token", async () => {
  const workflow = Bun.YAML.parse(
    await readFile(resolve(root, ".github/workflows/metrics.yml"), "utf8"),
  ) as {
    jobs: {
      metrics: {
        steps: { id?: string; if?: string; run?: string; env?: Record<string, string> }[];
      };
    };
  };
  const steps = workflow.jobs.metrics.steps;
  const refresh = steps.find((step) => step.run?.includes("scripts/metrics/refresh-pr.ts"));
  expect(refresh?.run).toContain("--report test-results/metrics/metrics.json");
  expect(refresh?.run).not.toContain("--dry-run");
  expect(refresh?.env?.GH_TOKEN).toBe("${{ steps.metrics-app.outputs.token }}");
  expect(steps.find((step) => step.id === "metrics-app")?.if).toContain("refs/heads/main");
});
