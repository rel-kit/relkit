/** A release needs a green nightly Core run at its commit or at an ancestor no Core change follows. */
import { afterAll, expect, test } from "bun:test";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  coreNightlyDecision,
  type CommitPaths,
  type NightlyRun,
} from "../../scripts/release-core-nightly.ts";

const root = resolve(import.meta.dir, "../..");
const bin = await mkdtemp(join(tmpdir(), "relkit-core-nightly-"));
afterAll(() => rm(bin, { recursive: true, force: true }));

const order = ["old", "tested", "release", "later"];
const run = (headSha: string, conclusion = "success", id = 1): NightlyRun => ({
  ...{ id, headSha, conclusion },
  url: `https://github.test/runs/${id}`,
});
const decide = (runs: readonly NightlyRun[], commits: readonly CommitPaths[] = []) =>
  coreNightlyDecision("release", runs, {
    reaches: (ancestor, commit) => order.indexOf(ancestor) <= order.indexOf(commit),
    commitsBetween: () => commits,
  });
const versioned: CommitPaths = {
  sha: "release",
  paths: [".changeset/release.json", "packages/relkit/package.json", "bun.lock", "CHANGELOG.md"],
};

test("a green run at the commit, or before a version-only or docs commit, is accepted", () => {
  expect(decide([run("release")])).toEqual({
    accepted: true,
    reason: "Core nightly run 1 covers release: https://github.test/runs/1",
  });
  expect(decide([run("tested")], [versioned]).accepted).toBe(true);
  expect(decide([run("tested")], [{ sha: "d", paths: ["README.md"] }]).accepted).toBe(true);
  // A run on a newer commit says nothing about the release commit.
  expect(decide([run("later", "failure", 2), run("release")]).accepted).toBe(true);
});

test("a commit without a run is refused", () => {
  for (const runs of [[], [run("later")]]) {
    const decision = decide(runs);
    expect(decision.accepted).toBe(false);
    expect(decision.reason).toContain("no completed core-nightly.yml run covers release");
  }
});

test("a failed latest run is refused and named, also when an older run was green", () => {
  const decision = decide([run("release", "failure", 7), run("tested", "success", 6)]);
  expect(decision.accepted).toBe(false);
  expect(decision.reason).toContain(
    "the latest run 7 ended with failure: https://github.test/runs/7",
  );
});

test("a Core change after the tested commit is refused and named", () => {
  const change = { sha: "abc", paths: ["README.md", "packages/relkit/src/engine/context.ts"] };
  const decision = decide([run("tested", "success", 5)], [versioned, change]);
  expect(decision.accepted).toBe(false);
  expect(decision.reason).toContain("abc changed packages/relkit/src/engine/context.ts after it");
  // A dependency update looks like a version commit but does not release one.
  const dependency = { sha: "dep", paths: ["packages/relkit/package.json", "bun.lock"] };
  expect(decide([run("tested")], [dependency]).reason).toContain(
    "dep changed packages/relkit/package.json after it",
  );
});

test("the release workflow packs and publishes only behind the gate", async () => {
  const release = Bun.YAML.parse(
    await readFile(join(root, ".github/workflows/ci.yml"), "utf8"),
  ) as { jobs: Record<string, { needs?: unknown; if?: string; steps?: { run?: string }[] }> };
  const gate = release.jobs["core-nightly"]!;
  expect(gate.if).toBe("needs.select-release-mode.outputs.mode == 'publish'");
  expect(gate.steps?.at(-1)?.run).toBe("bun scripts/release-core-nightly.ts");
  expect(release.jobs.pack?.needs).toContain("core-nightly");
  expect(release.jobs.publish?.if).toContain("needs.pack.result == 'success'");
});

/** Runs the issue script with a `gh` that lists the given issues and records every call. */
async function issue(open: readonly object[], env: Record<string, string> = {}) {
  const calls = join(bin, "calls");
  await writeFile(calls, "");
  await writeFile(
    join(bin, "gh"),
    `#!/bin/sh\nif test "$2" = list; then echo '${JSON.stringify(open)}'; else printf '%s\\n' "$*" >> '${calls}'; fi\n`,
  );
  await chmod(join(bin, "gh"), 0o755);
  const result = Bun.spawnSync(
    [join(root, "scripts/open-or-update-issue.sh"), "Core nightly fails", "Run: url"],
    { env: { ...process.env, ...env, PATH: `${bin}:${process.env.PATH}` } },
  );
  expect(result.exitCode, result.stderr.toString()).toBe(0);
  return { calls: await readFile(calls, "utf8"), output: result.stdout.toString() };
}

test("a failing nightly opens one issue and comments on the open one after that", async () => {
  expect((await issue([])).calls).toBe("issue create --title Core nightly fails --body Run: url\n");
  expect((await issue([{ number: 3, title: "Core nightly fails on Mars" }])).calls).toStartWith(
    "issue create",
  );
  expect((await issue([{ number: 12, title: "Core nightly fails" }])).calls).toBe(
    "issue comment 12 --body Run: url\n",
  );
});

test("a dry run sends nothing", async () => {
  const { calls, output } = await issue([], { DRY_RUN: "1" });
  expect(calls).toBe("");
  expect(output).toContain("dry run: gh issue create");
});
