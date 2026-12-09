/** Every Core feature names tests that exist and that a nightly workflow runs on each runtime. */
import { afterAll, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { coverageProblems, coverageTotals } from "../../scripts/maturity-coverage.ts";
import { CORE_COVERAGE } from "../../scripts/maturity-coverage-table.ts";
import type { FeatureCoverage, RuntimeTests } from "../../scripts/maturity-coverage.types.ts";
import { MATURITY_FEATURES } from "../../scripts/maturity.ts";
import { runsFile, runtimeJobs, suiteLines } from "../../scripts/maturity-workflows.ts";

const root = resolve(import.meta.dir, "../..");
const fixture = await mkdtemp(join(tmpdir(), "relkit-maturity-coverage-"));
afterAll(() => rm(fixture, { recursive: true, force: true }));

async function put(path: string, text: string): Promise<void> {
  await mkdir(dirname(join(fixture, path)), { recursive: true });
  await writeFile(join(fixture, path), text);
}

const workflow = (on: string, run: string) => `on:
  ${on}
jobs:
  features:
    strategy:
      matrix:
        runtime:
          - { name: Bun, kind: bun, node: "24" }
          - { name: Node 22, kind: node, node: "22" }
          - { name: Node 24, kind: node, node: "24" }
    steps:
      - run: ${run}
`;
const features = [{ name: "Events", tier: "core" as const }];
const row = (
  bun: RuntimeTests,
  node22: RuntimeTests,
  node24: RuntimeTests,
  kind: FeatureCoverage["kind"] = "runtime",
) => ({ Events: { kind, tests: { bun, node22, node24 }, paths: [] } });
const problems = (coverage: Readonly<Record<string, FeatureCoverage>>) =>
  coverageProblems({ root: fixture, features, coverage });

await put("tests/events.test.ts", "");
await put("tests/unrun.test.ts", "");
await put("tests/pull-request.test.ts", "");
await put(".github/workflows/nightly.yml", workflow("schedule: []", "vitest tests/events.test.ts"));
await put(
  ".github/workflows/pr.yml",
  workflow("pull_request: {}", "vitest tests/pull-request.test.ts"),
);
await put(
  ".github/workflows/unused.yml",
  workflow("workflow_call: {}", "vitest tests/unrun.test.ts"),
);
const events = ["tests/events.test.ts"];

test("the repository's Core features are covered on Bun, Node 22 and Node 24", () => {
  expect(coverageProblems({ root })).toEqual([]);
  const core = MATURITY_FEATURES.filter(({ tier }) => tier === "core").map(({ name }) => name);
  expect(Object.keys(CORE_COVERAGE)).toEqual(core);
  const totals = coverageTotals();
  for (const runtime of ["bun", "node22", "node24"])
    expect(totals.tested[runtime]! + totals.notOffered[runtime]!).toBe(core.length);
});

test("a covered feature passes", () => {
  expect(problems(row(events, events, events))).toEqual([]);
});

test("a feature without a test for a runtime fails and names both", () => {
  expect(problems(row(events, [], events))).toEqual(["Events has no test for node22"]);
  expect(problems({})).toEqual([
    "Events has no test for bun",
    "Events has no test for node22",
    "Events has no test for node24",
  ]);
});

test("a listed file that does not exist fails and names the file", () => {
  expect(problems(row(events, events, ["tests/gone.test.ts"]))).toEqual([
    "tests/gone.test.ts does not exist",
  ]);
});

test("a listed test no nightly workflow runs fails, also when a pull request runs it", () => {
  for (const file of ["tests/unrun.test.ts", "tests/pull-request.test.ts"])
    expect(problems(row([file], events, events))).toEqual([
      `Events: no nightly workflow runs ${file} on bun`,
    ]);
});

test("only a deploy target may leave a runtime out, with a reason", () => {
  expect(problems(row({ notOffered: "Node only" }, events, events, "deploy"))).toEqual([]);
  const refused = ["Events: only a deploy target may not offer bun, with a reason"];
  expect(problems(row({ notOffered: "Node only" }, events, events))).toEqual(refused);
  expect(problems(row({ notOffered: " " }, events, events, "deploy"))).toEqual(refused);
});

test("a feature in the coverage table that is not Core fails", () => {
  expect(
    problems({ ...row(events, events, events), Old: row(events, events, events).Events }),
  ).toEqual(["Old is in the coverage table but is not Core"]);
});

test("a file counts as run when a command names it, a prefix of it or a configuration above it", () => {
  const file = "packages/relkit/tests/agents/state.test.ts";
  expect(runsFile(`vitest ${file}`, file)).toBe(true);
  expect(runsFile("vitest packages/relkit/tests/agents/st", file)).toBe(true);
  expect(runsFile("vitest --config packages/relkit/tests/agents/vitest.config.ts", file)).toBe(
    true,
  );
  expect(runsFile("vitest --config vitest.config.ts", file)).toBe(false);
  expect(runsFile("vitest packages/relkit/tests/realtime/", file)).toBe(false);
  expect(runsFile("", file)).toBe(false);
});

test("a suite's lines for Node leave out the branch of the Bun leg", () => {
  const file = "tests/restart/agent-graph-restart.test.ts";
  expect(runsFile(suiteLines(root, "agent-restart", "bun"), file)).toBe(true);
  expect(runsFile(suiteLines(root, "agent-restart", "node22"), file)).toBe(false);
  const node = suiteLines(root, "runtime-rpc-realtime", "node24");
  expect(node).toContain("vitest tests/runtime-rpc/runtime-hono/realtime-");
  expect(node).not.toContain(".bun.test.ts");
});

test("the nightly run calls the same jobs as CI", () => {
  const jobs = runtimeJobs(root).filter(({ workflow: name }) => name === "core-runtimes.yml");
  expect(jobs.every(({ nightly }) => nightly)).toBe(true);
  expect(jobs.map(({ job }) => job)).toEqual([
    "features",
    "database-replicas",
    "http",
    "node-creation-pack",
    "node-creation",
    "container",
  ]);
});
