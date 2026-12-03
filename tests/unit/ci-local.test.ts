/** Covers what the local CI run changes in the workflow. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { everyJob, localCheckouts, localJobs } from "../../scripts/ci-local.js";

const root = resolve(import.meta.dir, "../..");
const source = await readFile(join(root, ".github/workflows/checks.yml"), "utf8");

test("the local workflow checks out no commit that GitHub does not have, and changes nothing else", () => {
  const local = localCheckouts(source);
  expect(source).toContain("ref: ${{ github.event.pull_request.head.sha }}");
  expect(local).not.toContain("ref: ${{ github.event.pull_request.head.sha }}");
  expect(source.split("\n").length - local.split("\n").length).toBe(2);
});

test("--all makes the scope job select every job and changes nothing else", () => {
  const all = everyJob(source);
  expect(all).not.toContain('bun scripts/ci-scope.ts < "$RUNNER_TEMP/changed-paths"');
  expect(all.match(/bun scripts\/ci-scope\.ts --all/gu)).toHaveLength(2);
  expect(all.split("\n").length).toBe(source.split("\n").length);
});

test("matrix legs run one at a time, and the jobs left to GitHub are skipped", async () => {
  for (const [name, job] of [
    ["core-runtimes", "container"],
    ["release-readiness", "dev-loop-benchmark"],
  ] as const) {
    const path = `.github/workflows/${name}.yml`;
    const copy = localJobs(await readFile(join(root, path), "utf8"), path);
    expect(localJobs(copy, path)).toBe(copy);
    const local = Bun.YAML.parse(copy) as {
      jobs: Record<string, { if?: string; strategy?: Record<string, unknown> }>;
    };
    expect(local.jobs[job]!.if).toContain("false && ");
    for (const { strategy } of Object.values(local.jobs))
      if (strategy !== undefined) expect(strategy["max-parallel"]).toBe(1);
  }
});
