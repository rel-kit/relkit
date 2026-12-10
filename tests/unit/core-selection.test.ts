/** A change selects the Core features whose paths it touches, and their suites. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { isCorePath, selectCore } from "../../scripts/core-selection.ts";
import { CORE_COVERAGE, LABS_COVERAGE } from "../../scripts/maturity-coverage-table.ts";
import { suiteNames } from "../../scripts/maturity-workflows.ts";

const root = resolve(import.meta.dir, "../..");

test("a change to one feature selects that feature's tests", () => {
  expect(selectCore(root, ["packages/better-auth/src/index.ts", "apps/docs/page.mdx"])).toEqual({
    features: ["Better Auth"],
    suites: ["core-app"],
    coreTests: ["better-auth"],
  });
  expect(selectCore(root, ["integrations/packages/s3/src/s3.ts"])).toEqual({
    features: ["Buckets"],
    suites: ["s3-conformance", "core-app"],
    coreTests: ["buckets"],
  });
});

test("a change to the engine, the compiler or a runtime adapter selects everything", () => {
  for (const path of [
    "packages/relkit/src/engine/context.ts",
    "packages/cli/src/compiler/normalize.ts",
    "packages/relkit/src/runtime/node/index.ts",
    "packages/relkit/src/launcher/index.ts",
    "packages/relkit/src/diagnostics/index.ts",
    "bun.lock",
  ]) {
    const selection = selectCore(root, [path]);
    expect(selection.features).toEqual(Object.keys({ ...CORE_COVERAGE, ...LABS_COVERAGE }));
    expect(selection.suites).toEqual(suiteNames(root));
    expect(selection.coreTests).toEqual([]);
  }
  expect(selectCore(root, undefined).suites).toEqual(suiteNames(root));
});

test("a change outside the Core features selects nothing, and a Labs provider its own suite", () => {
  expect(selectCore(root, ["apps/docs/content/docs/index.mdx", "README.md"])).toEqual({
    features: [],
    suites: [],
    coreTests: [],
  });
  expect(selectCore(root, ["integrations/packages/sentry/src/index.ts"]).suites).toEqual([
    "sentry-conformance",
  ]);
  expect(isCorePath("README.md")).toBe(false);
  expect(isCorePath("packages/relkit/src/database/index.ts")).toBe(true);
});

test("a change to a database capability selects its row and the suites of its databases", () => {
  const replicas = selectCore(root, ["packages/relkit/src/database/replica-session.ts"]);
  expect(replicas.features).toEqual(["Database module", "Read replicas"]);
  expect(replicas.suites).toContain("database-replicas");
  const views = selectCore(root, [
    "integrations/packages/mysql/tests/conformance/capabilities-entities.ts",
  ]);
  expect(views.features).toContain("Database views");
  expect(views.suites).toContain("mysql-capabilities");
});

test("every source of the Core package is a Core path", () => {
  const files = Bun.spawnSync(["git", "ls-files", "packages/relkit/src", "packages/cli/src"], {
    cwd: root,
  });
  const sources = files.stdout
    .toString()
    .split("\n")
    .filter((path) => path.endsWith(".ts"));
  expect(sources.length).toBeGreaterThan(500);
  expect(sources.filter((path) => !isCorePath(path))).toEqual([]);
});

test("every suite is a step of the features job or the replica job, and every step a suite", () => {
  type Job = { if?: string; steps: { run?: string; if?: string }[] };
  const workflow = Bun.YAML.parse(
    readFileSync(join(root, ".github/workflows/core-runtimes.yml"), "utf8"),
  ) as { jobs: { features: Job; "database-replicas": Job } };
  const steps = workflow.jobs.features.steps.flatMap((step) => {
    const suite = /^scripts\/runtime-features\.sh ([\w-]+)$/u.exec(step.run ?? "")?.[1];
    if (suite !== undefined)
      expect(step.if).toContain(`contains(fromJSON(inputs.suites), '${suite}')`);
    return suite ?? [];
  });
  // The replica job runs one suite, and runs only when it is selected.
  const replicas = workflow.jobs["database-replicas"];
  // `scripts/ci-local.ts` turns the job off in its copy by putting `false && ` in front.
  expect(replicas.if?.replace(/^false && /u, "")).toBe(
    "contains(fromJSON(inputs.suites), 'database-replicas')",
  );
  expect(
    replicas.steps.map((step) => step.run).filter((run) => run?.includes("runtime-features")),
  ).toEqual(["scripts/runtime-features.sh database-replicas"]);
  expect([...steps, "database-replicas"].sort()).toEqual(suiteNames(root).sort());
});

test("the feature paths exist", () => {
  const missing = Object.values({ ...CORE_COVERAGE, ...LABS_COVERAGE })
    .flatMap(({ paths }) => paths)
    .filter((prefix) => {
      const files = Bun.spawnSync(["git", "ls-files", `${prefix}*`], { cwd: root }).stdout;
      return files.length === 0;
    });
  // Areas whose tests live elsewhere have no `packages/relkit/tests/<area>` of their own.
  expect(missing.filter((path) => !path.startsWith("packages/relkit/tests/"))).toEqual([]);
});
