/** Covers what the local CI run changes in the workflow. */
import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { localCheckouts, localJobs, selectJobs } from "../../scripts/ci-local.js";
import { lockCiLocal } from "../../scripts/ci-local-lock.js";

const root = resolve(import.meta.dir, "../..");
const source = await readFile(join(root, ".github/workflows/checks.yml"), "utf8");

test("the local workflow checks out no commit that GitHub does not have, and changes nothing else", () => {
  const local = localCheckouts(source);
  expect(source).toContain("ref: ${{ github.event.pull_request.head.sha }}");
  expect(local).not.toContain("ref: ${{ github.event.pull_request.head.sha }}");
  expect(source.split("\n").length - local.split("\n").length).toBe(2);
});

test("the local run makes the scope job select other jobs and changes nothing else", () => {
  const all = selectJobs(source, "all");
  expect(all).not.toContain('< "$RUNNER_TEMP/changed-paths"');
  expect(all.match(/bun scripts\/ci-scope\.ts --all/gu)).toHaveLength(2);
  expect(all.split("\n").length).toBe(source.split("\n").length);
  const base = selectJobs(source, "base");
  expect(base).toContain('bun scripts/ci-scope.ts --base < "$RUNNER_TEMP/changed-paths"');
  expect(base.replace("ci-scope.ts --base", "ci-scope.ts")).toBe(source);
});

test("matrix legs run one at a time, and the jobs left to GitHub are skipped", async () => {
  for (const [name, job] of [
    ["core-runtimes", "container"],
    ["core-runtimes", "features"],
    ["core-runtimes", "database-replicas"],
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

test("a second local run waits for the first and takes a lock its owner left behind", () => {
  const directory = mkdtempSync(join(tmpdir(), "relkit-ci-lock-"));
  const path = join(directory, "a.lock");
  try {
    const release = lockCiLocal(path);
    expect(typeof release).toBe("function");
    expect(lockCiLocal(path)).toBe(process.pid);
    (release as () => void)();
    writeFileSync(path, "999999999");
    const again = lockCiLocal(path);
    expect(typeof again).toBe("function");
    (again as () => void)();
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
