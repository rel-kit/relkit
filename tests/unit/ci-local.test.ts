/** Covers what the local CI run changes in the workflow. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { everyJob, localCheckouts } from "../../scripts/ci-local.js";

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
