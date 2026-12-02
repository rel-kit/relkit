/** A release needs valid committed measurements of its own code, within the blocking budgets. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  benchmarkProblems,
  isMeasuredPath,
  REFERENCE_MACHINE,
  REFERENCE_REPORT,
  RUNNER_REPORT,
  type ReleaseTree,
} from "../../scripts/release-benchmarks.ts";
import {
  measurement,
  runnerHost,
  type RunVariation,
} from "../../scripts/tests/dev-loop-container.fixture.ts";

const root = resolve(import.meta.dir, "../..");
const MEASURED = "0".repeat(40);
const reference = { ...runnerHost(), ...REFERENCE_MACHINE };
const runs = (...p95s: readonly number[]): RunVariation[] => p95s.map((p95At100) => ({ p95At100 }));
const valid = measurement(runs(900, 1_100, 950), reference);
const onRunner = measurement(runs(1_400, 1_400, 1_400));

/** Judges a release with the given reports and the commits after the measured one, oldest first. */
function judge(
  reports: { readonly reference?: unknown; readonly runner?: unknown },
  commits: readonly (readonly string[])[] = [["apps/docs/data/dev-loop-reference.json"]],
  known = true,
): string[] {
  const index = (commit: string) => (commit === MEASURED ? 0 : Number(commit.slice(1)));
  const files = new Map<string, string>();
  for (const [path, report] of [
    [REFERENCE_REPORT, reports.reference],
    [RUNNER_REPORT, reports.runner],
  ] as const)
    if (report !== undefined)
      files.set(path, typeof report === "string" ? report : JSON.stringify(report));
  const tree: ReleaseTree = {
    read: (_commit, path) => files.get(path),
    has: () => known,
    differs: (from, to) => commits.slice(index(from), index(to)).flat(),
    parent: (commit) => `c${index(commit) - 1}`,
  };
  return benchmarkProblems(`c${commits.length}`, tree);
}

const versioned = [".changeset/release.json", "packages/relkit/package.json", "bun.lock"];

test("valid measurements of the released code are accepted, also before a version or docs commit", () => {
  const reports = { reference: valid, runner: onRunner };
  expect(judge(reports)).toEqual([]);
  expect(judge(reports, [["README.md"], versioned])).toEqual([]);
  expect(judge(reports, [versioned, ["packages/cli/tests/a.test.ts"]])).toEqual([]);
});

test("a missing or unreadable report is refused", () => {
  expect(judge({ runner: onRunner })).toEqual([`${REFERENCE_REPORT}: no report at c1`]);
  expect(judge({ reference: valid })).toEqual([`${RUNNER_REPORT}: no report at c1`]);
  expect(judge({ reference: "{", runner: onRunner })).toEqual([`${REFERENCE_REPORT}: not JSON`]);
});

test("a measurement of other code is refused and the difference is named", () => {
  const reports = { reference: valid, runner: onRunner };
  const changed = judge(reports, [["packages/cli/src/a.ts"], versioned]);
  expect(changed[0]).toContain(`measured ${MEASURED}, and packages/cli/src/a.ts differs in c1`);
  // A dependency update looks like a version commit and is none.
  expect(judge(reports, [["bun.lock"]])[0]).toContain("bun.lock differs in c1");
  expect(judge(reports, [], false)[0]).toContain(`its commit ${MEASURED} is not in the repository`);
  const unnamed = { ...valid, commit: undefined };
  expect(judge({ ...reports, reference: unnamed })[0]).toContain("it names no commit");
  const dirty = measurement(runs(900, 900, 900), reference, "checkout with uncommitted changes");
  expect(judge({ ...reports, reference: dirty })[0]).toContain("uncommitted changes");
});

test("an invalid measurement is refused, whatever its stored verdict says", () => {
  const of = (report: object) => judge({ reference: report, runner: onRunner })[0];
  expect(of({ ...measurement(runs(900, 900), reference), valid: true })).toContain("is 3 runs");
  const swapping = measurement(
    [...runs(900, 900), { p95At100: 900, readback: { memorySwapMax: "max" } }],
    reference,
  );
  expect(of({ ...swapping, valid: true, problems: [] })).toContain("Run 3");
  expect(of({ ...valid, version: 1 })).toContain("not measured in the reference container");
  const small = valid.runs.map((run) => ({ ...run, sizes: run.sizes.slice(0, 2) }));
  expect(of({ ...valid, runs: small })).toContain("no measurement for 500 functions");
});

test("a 100-function budget missed on the reference machine, or another machine, is refused", () => {
  const of = (report: object) => judge({ reference: report, runner: onRunner })[0];
  expect(of(measurement(runs(1_001, 990, 1_050), reference))).toContain("reload p95 1001.0 ms");
  for (const other of [{ cpu: "Apple M4" }, { cpus: 8 }, { runner: "github-actions macos" }])
    expect(of(measurement(runs(900, 900, 900), { ...reference, ...other }))).toContain(
      "not on the reference machine",
    );
  expect(judge({ reference: valid, runner: valid })[0]).toContain("not on a runner");
});

test("the benchmark's own files and every package source count, tests and prose do not", () => {
  for (const path of [
    "packages/cli/src/a.ts",
    "integrations/packages/s3/src/s3.ts",
    "integrations/packages/s3/package.json",
    "scripts/dev-loop-benchmark/Dockerfile",
    "bun.lock",
  ])
    expect(isMeasuredPath(path), path).toBe(true);
  for (const path of [
    "packages/cli/tests/a.test.ts",
    "integrations/packages/s3/tests/s3.test.ts",
    "packages/cli/README.md",
    "openspec/PROGRESS.md",
    "apps/docs/data/metrics.json",
  ])
    expect(isMeasuredPath(path), path).toBe(false);
});

test("the release workflow packs only behind the gate", async () => {
  const release = Bun.YAML.parse(
    await readFile(join(root, ".github/workflows/ci.yml"), "utf8"),
  ) as { jobs: Record<string, { needs?: unknown; if?: string; steps?: { run?: string }[] }> };
  const gate = release.jobs.benchmarks!;
  expect(gate.if).toBe("needs.select-release-mode.outputs.mode == 'publish'");
  expect(gate.steps?.at(-1)?.run).toBe("bun scripts/release-benchmarks.ts");
  expect(release.jobs.pack?.needs).toEqual(["select-release-mode", "core-nightly", "benchmarks"]);
});
