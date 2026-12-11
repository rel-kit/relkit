/** Exercises real CLI decisions against competing main snapshots, original archives and retryable follow-up dispatch. */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { withReleaseFixture } from "../fixtures/release-selection.js";

test("the fake GitHub boundary keeps state and dispatch records inside its fixture", () =>
  withReleaseFixture(async (f) => {
    const source = await f.plan();
    await f.change();
    const main = f.commit();
    const foreign = join(f.root, "foreign.txt");
    await writeFile(foreign, "preserve me");
    const result = await f.run(
      { sha: source, mainSha: main, ciSha: main, complete: true },
      { STATE: foreign, CALLS: foreign, PUBLISHED_SOURCE_SHA: source },
      ["--reconcile"],
    );
    expect(result.code, result.diagnostics).toBe(0);
    expect(result.calls).toContain(`inputs[verified_sha]=${main}`);
    expect(await readFile(foreign, "utf8")).toBe("preserve me");
  }));

test(
  "empty changesets do nothing; pending changes require exact successful current main CI",
  () =>
    withReleaseFixture(async (f) => {
      expect((await f.run()).output).toContain("mode=none");
      await f.change();
      const version = (await f.run()).output;
      expect(version).toContain("mode=version");
      // Versioning reads the creation measurements of the run that verified the commit.
      expect(version).toContain("ci_run_id=900");
      expect((await f.run({ noCi: true })).output).toContain("mode=none");
      const wrong = await f.run({ ciSha: "a".repeat(40) });
      expect(wrong.code).not.toBe(0);
    }),
  30_000,
);

test(
  "main advancing before the first pack publishes the original verified version commit",
  () =>
    withReleaseFixture(async (f) => {
      const source = await f.plan();
      expect((await f.run()).output).toBe(`mode=publish\nsha=${source}\nci_run_id=900\n`);
      await f.change();
      const advanced = f.commit();
      const selected = await f.run({ sha: source, mainSha: advanced });
      expect(selected.code, selected.diagnostics).toBe(0);
      expect(selected.output).toBe(`mode=publish\nsha=${source}\nci_run_id=900\n`);
      expect((await f.run({ sha: source, noCi: true })).output).toContain("mode=none");
      const next = await f.run({ complete: true, mainSha: advanced, ciSha: advanced });
      expect(next.output).toBe(`mode=version\nsha=${advanced}\nci_run_id=900\n`);
    }),
  30_000,
);

test(
  "an old queued snapshot recovers an archive produced by a newer execution",
  () =>
    withReleaseFixture(async (f) => {
      const source = await f.plan();
      const newer = f.commit();
      f.git("checkout", "--detach", source);
      const recovered = await f.run({ sha: source, executionSha: newer, previous: true });
      expect(recovered.code, recovered.diagnostics).toBe(0);
      expect(recovered.output).toContain(`mode=recover\nsha=${source}\nartifact_id=123`);
      for (const failure of [{ expired: true }, { missing: true }]) {
        const refused = await f.run({
          sha: source,
          executionSha: newer,
          previous: true,
          ...failure,
        });
        expect(refused.code).not.toBe(0);
        expect(refused.diagnostics).toContain("Original release archives");
      }
      expect(
        (await f.run({ sha: source, executionSha: newer }, { RECOVERY_RUN_ID: "42" })).output,
      ).toContain("mode=recover");
      // A Release run started by the merge itself is listed in the same history.
      const merge = await f.run({
        sha: source,
        executionSha: newer,
        previous: true,
        previousEvent: "push",
      });
      expect(merge.output).toContain(`mode=recover\nsha=${source}\nartifact_id=123`);
    }),
  30_000,
);

test(
  "formatting cannot move batch identity and semantic same-version edits are rejected",
  () =>
    withReleaseFixture(async (f) => {
      const source = await f.plan();
      const path = join(f.root, ".changeset/release.json");
      const plan = JSON.parse(await readFile(path, "utf8"));
      await writeFile(path, JSON.stringify(plan, null, 2));
      f.commit();
      expect((await f.run({ sha: source })).output).toBe(
        `mode=publish\nsha=${source}\nci_run_id=900\n`,
      );
      plan.packages[0].version = "0.7.11";
      await writeFile(path, JSON.stringify(plan));
      f.commit();
      const refused = await f.run({ sha: source });
      expect(refused.code).not.toBe(0);
      expect(refused.diagnostics).toContain("without a new batch version");
    }),
  30_000,
);

test(
  "publication requeues newer verified work; retrying a failed dispatch progresses and same-SHA runs stop",
  () =>
    withReleaseFixture(async (f) => {
      const source = await f.plan();
      await f.change();
      const main = f.commit();
      const env = { PUBLISHED_SOURCE_SHA: source };
      const state = { sha: source, mainSha: main, ciSha: main, complete: true };
      const failed = await f.run({ ...state, dispatchFails: true }, env, ["--reconcile"]);
      expect(failed.code).not.toBe(0);
      const retry = await f.run(state, env, ["--reconcile"]);
      expect(retry.code, retry.diagnostics).toBe(0);
      expect(retry.calls).toContain(`inputs[verified_sha]=${main}`);
      expect((await f.run(state)).output).toContain("mode=version");
      expect((await f.run(state, {}, ["--reconcile"])).calls).toBe("");
      expect((await f.run({ ...state, noCi: true }, env, ["--reconcile"])).calls).toBe("");
      f.git("checkout", "--detach", source);
      expect((await f.run(state, {}, ["--reconcile"])).calls).toContain(
        `inputs[verified_sha]=${main}`,
      );
    }),
  30_000,
);

test(
  "a merged pull request run publishes before main CI finishes, and versioning waits for main CI",
  () =>
    withReleaseFixture(async (f) => {
      await f.change();
      const base = f.commit();
      const tree = (sha: string) => f.git("rev-parse", `${sha}^{tree}`);
      const pull = { id: 902, tree: tree(base) };
      const pending = { noCi: true, pullRuns: { [base]: pull } };
      // Versioning waits for main CI: the pull request run may not have measured creation.
      expect((await f.run(pending)).output).toBe(`mode=none\nsha=${base}\n`);
      // Once main CI has verified the same commit, versioning reads that run's measurements.
      expect((await f.run({ pullRuns: { [base]: pull } })).output).toBe(
        `mode=version\nsha=${base}\nci_run_id=900\n`,
      );
      for (const refused of [
        { ...pull, tree: "b".repeat(40) },
        { ...pull, fork: true },
        { ...pull, conclusion: "failure" },
      ])
        expect((await f.run({ noCi: true, pullRuns: { [base]: refused } })).output).toBe(
          `mode=none\nsha=${base}\n`,
        );
      const source = await f.plan();
      const release = { id: 901, tree: tree(source) };
      const published = await f.run({ noCi: true, pullRuns: { [source]: release, [base]: pull } });
      expect(published.code, published.diagnostics).toBe(0);
      expect(published.output).toBe(
        `mode=publish\nsha=${source}\nci_run_id=901\nevidence_run_id=902\n`,
      );
      expect((await f.run({ noCi: true, pullRuns: { [source]: release } })).output).toBe(
        `mode=publish\nsha=${source}\nci_run_id=901\n`,
      );
    }),
  30_000,
);

test(
  "a commit already versioned by an open release pull request is not versioned again",
  () =>
    withReleaseFixture(async (f) => {
      await f.change();
      const head = f.commit();
      expect((await f.run({ releasePull: "current" })).output).toBe(`mode=none\nsha=${head}\n`);
      expect((await f.run({ releasePull: "stale" })).output).toBe(
        `mode=version\nsha=${head}\nci_run_id=900\n`,
      );
    }),
  30_000,
);

test(
  "a skipped version is never published, and the next batch is versioned from main",
  () =>
    withReleaseFixture(async (f) => {
      const source = await f.plan("0.12.1");
      expect((await f.run()).output).toBe(`mode=none\nsha=${source}\n`);
      await f.change();
      const main = f.commit();
      expect((await f.run({ mainSha: main, ciSha: main })).output).toBe(
        `mode=version\nsha=${main}\nci_run_id=900\n`,
      );
      const next = await f.plan("0.12.2");
      expect((await f.run()).output).toBe(`mode=publish\nsha=${next}\nci_run_id=900\n`);
    }),
  30_000,
);

test("nothing but the verified commit decides a release", async () => {
  const release = Bun.YAML.parse(
    await readFile(join(import.meta.dir, "../../.github/workflows/ci.yml"), "utf8"),
  ) as { jobs: Record<string, { needs?: string }> };
  expect(release.jobs.pack?.needs).toBe("select-release-mode");
});
