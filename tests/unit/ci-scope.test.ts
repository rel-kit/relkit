/** A pull request runs what its paths can affect, and the gate accepts exactly that selection. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  baseScope,
  ciScope,
  fastLane,
  mainPush,
  outputLines,
  type CiScope,
} from "../../scripts/ci-scope.ts";
import { CI_GROUPS, CI_GROUPS_BY_PATH, NOT_MEASURED_PATHS } from "../../scripts/ci-scope-table.ts";
import { suiteNames } from "../../scripts/maturity-workflows.ts";
import { RELEASE_BRANCH } from "../../scripts/release-pr-scope.ts";

const root = resolve(import.meta.dir, "../..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

interface Job {
  readonly if?: string;
  readonly needs?: string | readonly string[];
  readonly env?: Readonly<Record<string, string>>;
  readonly steps?: readonly { readonly run?: string }[];
  readonly outputs?: Readonly<Record<string, string>>;
}
const jobs = (Bun.YAML.parse(read(".github/workflows/checks.yml")) as { jobs: Record<string, Job> })
  .jobs;

const scope = (...paths: string[]): CiScope =>
  ciScope(root, {
    paths,
    headRef: "feature",
    headRepository: "rel-kit/relkit",
    repository: "rel-kit/relkit",
  });
const groups = (selection: CiScope) => CI_GROUPS.filter((group) => selection.groups[group]);

test("guidance, specifications and issue templates need only the jobs that always run", () => {
  for (const path of [
    "AGENTS.md",
    "WRITING.md",
    "docs/maintainers/releasing.md",
    "openspec/PROGRESS.md",
    ".claude/CLAUDE.md",
    ".agents/skills/hono/SKILL.md",
    ".github/ISSUE_TEMPLATE/bug.yml",
    ".github/workflows/metrics.yml",
  ]) {
    const selection = scope(path);
    expect({ path, full: selection.full, core: selection.core }).toEqual({
      path,
      full: false,
      core: false,
    });
    expect(groups(selection)).toEqual([]);
  }
});

test("a path selects its own jobs", () => {
  expect(groups(scope("apps/docs/content/docs/index.mdx"))).toEqual(["docs", "packaging"]);
  expect(groups(scope("README.md"))).toEqual(["packaging"]);
  expect(groups(scope(".changeset/auto-pr-1.md"))).toEqual(["packaging"]);
  // The generated API pages link to tests.
  expect(groups(scope("tests/unit/ci-scope.test.ts"))).toEqual(["docs"]);
  // A template depends on the Postgres package, so a change to it runs everything.
  const postgres = scope("integrations/packages/postgres/src/index.ts");
  expect(groups(postgres)).toEqual([...CI_GROUPS]);
  expect(postgres.suites).toContain("postgres-conformance");
  expect(postgres.suites).toContain("postgres-capabilities");
  expect(postgres.core).toBe(true);
  // The MySQL package runs its own job, its Core suites (the driver's and the database
  // capabilities' and the read replicas'), and the docs and packaging jobs.
  const mysql = scope("integrations/packages/mysql/src/providers.ts");
  expect(mysql.full).toBe(false);
  expect(groups(mysql)).toEqual(["docs", "packaging", "mysql"]);
  expect(mysql.suites).toEqual(["mysql-conformance", "mysql-capabilities", "database-replicas"]);
  expect(mysql.core).toBe(true);
  // So does the MongoDB package.
  const mongodb = scope("integrations/packages/mongodb/src/providers.ts");
  expect(mongodb.full).toBe(false);
  expect(groups(mongodb)).toEqual(["docs", "packaging", "mongodb"]);
  expect(mongodb.suites).toEqual([
    "mongodb-conformance",
    "mongodb-capabilities",
    "database-replicas",
  ]);
  expect(mongodb.core).toBe(true);
  expect(scope("CONTRIBUTING.md").quickstart).toBe(true);
  expect(groups(scope("AGENTS.md", "apps/docs/a.ts"))).toEqual(["docs", "packaging"]);
});

test("any other path selects every job", () => {
  for (const path of [
    "packages/relkit/src/index.ts",
    "packages/client/src/index.ts",
    "integrations/packages/langchain/src/index.ts",
    "integrations/packages/local/src/index.ts",
    "integrations/packages/new-provider/src/index.ts",
    "templates/default/v1/api/package.json",
    "examples/commerce/package.json",
    "tests/core-app/package.json",
    "scripts/build.ts",
    "scripts/ci-scope-table.ts",
    "bun.lock",
    "package.json",
    ".changeset/config.json",
    ".github/workflows/checks.yml",
    ".github/workflows/ci.yml",
    ".github/workflows/new.yml",
    "tools/a",
    "new-folder/a.md",
  ]) {
    const selection = scope("AGENTS.md", path);
    expect({ path, full: selection.full }).toEqual({ path, full: true });
    expect(groups(selection)).toEqual([...CI_GROUPS]);
    expect(selection.core).toBe(true);
  }
});

test("a change that cannot affect the development loop leaves out only its benchmark", () => {
  for (const path of [
    "scripts/release-source.ts",
    "scripts/ci-scope-table.ts",
    "tests/container/image.test.ts",
    ".github/workflows/ci.yml",
  ])
    expect(scope(path)).toMatchObject({ full: true, benchmark: false, complete: false });
  for (const path of [
    "packages/relkit/src/index.ts",
    "packages/client/src/index.ts",
    "templates/default/v1/api/package.json",
    "examples/commerce/package.json",
    "scripts/build.ts",
    "scripts/ci-install.ts",
    "bun.lock",
    "new-folder/a.md",
  ])
    expect(scope("scripts/release-check.ts", path)).toMatchObject({
      full: true,
      benchmark: true,
      complete: true,
    });
  expect(scope()).toMatchObject({ benchmark: true, complete: true });
  expect(ciScope(root, undefined)).toMatchObject({ benchmark: true, complete: true });
  expect(scope("AGENTS.md")).toMatchObject({ benchmark: false, complete: false });
});

test("no file the benchmark imports is listed as unable to change it", () => {
  const pending = [
    "scripts/benchmark-dev-loop.ts",
    "scripts/check-dev-loop-budgets.ts",
    "scripts/tests/dev-loop-benchmark.test.ts",
    "scripts/tests/dev-loop-container.test.ts",
    "scripts/tests/dev-loop-container-limits.test.ts",
    "scripts/tests/dev-loop-blocking.test.ts",
  ];
  const seen = new Set<string>();
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, target] of read(file).matchAll(/(?:from|import) ?\(?"(\.[^"]+)"/gu))
      pending.push(join(dirname(file), target!.replace(/\.js$/u, ".ts")));
  }
  expect(seen.size).toBeGreaterThan(15);
  expect([...seen].filter((file) => NOT_MEASURED_PATHS.some((rule) => rule.test(file)))).toEqual(
    [],
  );
});

test("a quick local run keeps only the jobs that always run and the workflow checks", () => {
  const base = baseScope(scope(".github/workflows/checks.yml", "packages/cli/src/a.ts"));
  expect(outputLines(base).filter((line) => line.endsWith("=true"))).toEqual([
    "workflows=true",
    "code=true",
  ]);
});

test("an empty diff and every run that is not a pull request select every job", () => {
  for (const selection of [scope(), ciScope(root, undefined)]) {
    expect(selection.full).toBe(true);
    expect(groups(selection)).toEqual([...CI_GROUPS]);
    expect(selection.suites).toEqual(suiteNames(root));
    expect(selection.quickstart).toBe(true);
  }
  expect(ciScope(root, undefined).creation).toBe(false);
});

test("a workflow change runs the workflow checks, with or without the other jobs", () => {
  for (const path of [".github/workflows/metrics.yml", ".github/workflows/checks.yml"])
    expect(scope(path).workflows).toBe(true);
  expect(scope("scripts/workflow-lint.ts").workflows).toBe(true);
  expect(scope("packages/relkit/src/index.ts").workflows).toBe(false);
  expect(ciScope(root, undefined).workflows).toBe(true);
});

test("creation runs for the paths that decide what a created project is", () => {
  for (const path of ["packages/cli/src/a.ts", "templates/a", "packages/create-relkit/src/a.ts"])
    expect(scope(path).creation).toBe(true);
  expect(scope("packages/relkit/src/index.ts").creation).toBe(false);
});

test("the version-only release pull request can verify a release and leaves out the docs", () => {
  const release = {
    headRef: RELEASE_BRANCH,
    headRepository: "rel-kit/relkit",
    repository: "rel-kit/relkit",
  };
  const paths = [
    ".changeset/release.json",
    "CHANGELOG.md",
    "packages/relkit/package.json",
    "bun.lock",
  ];
  const selection = ciScope(root, { ...release, paths });
  expect(selection).toMatchObject({ full: true, versionOnly: true, quickstart: false, core: true });
  expect(groups(selection)).toEqual(["packaging", "postgres", "mysql", "mongodb", "container"]);
  expect(ciScope(root, { ...release, paths: [...paths, "scripts/a.ts"] })).toMatchObject({
    full: true,
    versionOnly: false,
    groups: { docs: true },
  });
  expect(ciScope(root, { ...release, headRepository: "fork/relkit", paths }).versionOnly).toBe(
    false,
  );
});

test("the listed integrations are no dependency of a template, RelKit or another package", () => {
  const files = Bun.spawnSync(
    [
      "git",
      "ls-files",
      "packages/*/package.json",
      "templates/*/package.json",
      "integrations/packages/*/package.json",
    ],
    { cwd: root },
  );
  // @relkit/testing opens MySQL and MongoDB test databases through optional peers; the mysql and
  // mongodb jobs that a change to either package selects run those tests (`bun run test:mysql`,
  // `bun run test:mongodb`).
  const ownJob: Readonly<Record<string, string>> = {
    "@relkit/mysql": "packages/testing/package.json",
    "@relkit/mongodb": "packages/testing/package.json",
  };
  const names = new Set(
    files.stdout
      .toString()
      .split("\n")
      .filter((path) => path !== "")
      .flatMap((path) => {
        const manifest = JSON.parse(read(path)) as Record<string, Record<string, string>>;
        return ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]
          .flatMap((section) => Object.keys(manifest[section] ?? {}))
          .filter((name) => ownJob[name] !== path);
      }),
  );
  const listed = Bun.spawnSync(["git", "ls-files", "integrations/packages/*/package.json"], {
    cwd: root,
  })
    .stdout.toString()
    .split("\n")
    .filter((path) => path !== "" && CI_GROUPS_BY_PATH.some(([pattern]) => pattern.test(path)));
  expect(listed.length).toBe(8);
  expect(
    listed.filter((path) => names.has((JSON.parse(read(path)) as { name: string }).name)),
  ).toEqual([]);
});

test("every job always runs, or follows the scope and the gate knows it", () => {
  const outputs = outputLines(scope("AGENTS.md")).map((line) => line.split("=")[0]!);
  expect(Object.keys(jobs.scope!.outputs!).sort()).toEqual([...outputs].sort());
  // Follow the event, not the paths.
  const always = ["static", "types-and-tests", "scope", "ci-gate"];
  const byEvent = [
    "certify-create",
    "auto-changeset",
    "dependency-update",
    "dependency-review",
    "dispatch-release",
  ];
  for (const [name, job] of Object.entries(jobs)) {
    if (always.includes(name) || byEvent.includes(name)) continue;
    expect({ name, follows: /needs\.scope\.outputs\.\w+ == 'true'/u.test(job.if ?? "") }).toEqual({
      name,
      follows: true,
    });
    expect([job.needs].flat()).toContain("scope");
  }
  expect(
    [
      ...(jobs["ci-gate"]!.needs as string[]),
      "ci-gate",
      "certify-create",
      "dispatch-release",
    ].sort(),
  ).toEqual(Object.keys(jobs).sort());
});

test("the gate requires what the scope selects and refuses everything else", () => {
  const gate = jobs["ci-gate"]!;
  const env = Object.keys(gate.env!);
  const script = gate.steps![0]!.run!;
  const run = (selected: string, overrides: Record<string, string> = {}) =>
    Bun.spawnSync(["bash", "-e", "-c", script], {
      env: {
        PATH: process.env.PATH ?? "",
        ...Object.fromEntries(
          env.map((name) => {
            if (!name.endsWith("_RESULT")) return [name, selected];
            const base = /^(SCOPE|STATIC|TYPES|AUTO_CHANGESET)_/u.test(name);
            return [name, selected === "true" || base ? "success" : "skipped"];
          }),
        ),
        ...overrides,
      },
    }).exitCode;
  expect(run("true")).toBe(0);
  expect(run("false")).toBe(0);
  // A scope that failed leaves every output empty.
  expect(run("false", { SCOPE_RESULT: "failure" })).not.toBe(0);
  expect(run("")).not.toBe(0);
  for (const name of env.filter((key) => key.endsWith("_RESULT"))) {
    for (const result of ["failure", "cancelled", ""]) {
      expect({ name, result, passed: run("true", { [name]: result }) === 0 }).toEqual({
        name,
        result,
        passed: false,
      });
      expect({ name, result, passed: run("false", { [name]: result }) === 0 }).toEqual({
        name,
        result,
        passed: false,
      });
    }
    if (/^(AUTO_CHANGESET|DEPENDENCY_REVIEW|DEPENDENCY_UPDATE)_/u.test(name)) continue;
    expect({ name, passed: run("true", { [name]: "skipped" }) === 0 }).toEqual({
      name,
      passed: false,
    });
  }
});

test("every main run measures creation on every template, which versioning reads", () => {
  // select-release.ts versions only from a main run of the commit; this is why that is enough.
  const main = ciScope(root, undefined);
  expect(main.full).toBe(true);
  expect(main.versionOnly).toBe(false);
  expect(main.groups.packaging).toBe(true);
  const readiness = (
    Bun.YAML.parse(read(".github/workflows/checks.yml")) as {
      jobs: Record<string, { if?: string; with?: Record<string, string> }>;
    }
  ).jobs["release-readiness"]!;
  expect(readiness.if).toContain("needs.scope.outputs.packaging == 'true'");
  expect(readiness.with).toMatchObject({
    version_only: "${{ needs.scope.outputs.version_only == 'true' }}",
    packaging_only: "${{ needs.scope.outputs.full != 'true' }}",
  });
  // A docs-only pull request leaves creation out; its merge's main run still measures it.
  expect(scope("apps/docs/content/docs/index.mdx").full).toBe(false);
});

test("a change to documents alone leaves out the type-checks", () => {
  for (const path of [
    "AGENTS.md",
    "README.md",
    "docs/testing.md",
    "openspec/PROGRESS.md",
    ".changeset/auto-pr-1.md",
  ])
    expect({ path, code: scope(path).code }).toEqual({ path, code: false });
  for (const path of [
    "packages/relkit/src/index.ts",
    "apps/docs/a.mdx",
    ".agents/skills/a/SKILL.md",
  ])
    expect({ path, code: scope("AGENTS.md", path).code }).toEqual({ path, code: true });
  expect(scope().code).toBe(true);
  expect(ciScope(root, undefined).code).toBe(true);
});

test("the fast lane of a pull request keeps the base jobs and its own database job", () => {
  const paths = ["packages/relkit/src/index.ts", "integrations/packages/mysql/src/providers.ts"];
  const fast = fastLane(scope(...paths), paths);
  expect(fast).toMatchObject({ full: false, benchmark: false, complete: false, core: false });
  expect(fast).toMatchObject({ creation: false, quickstart: false, code: true });
  expect(groups(fast)).toEqual(["mysql"]);
  const release = {
    headRef: RELEASE_BRANCH,
    headRepository: "rel-kit/relkit",
    repository: "rel-kit/relkit",
    paths: ["CHANGELOG.md", "packages/relkit/package.json"],
  };
  const versionOnly = ciScope(root, release);
  expect(fastLane(versionOnly, release.paths)).toEqual(versionOnly);
});

test("a push to main runs every job but the benchmark and the quickstart", () => {
  const main = mainPush(ciScope(root, undefined));
  expect(main).toMatchObject({ full: true, benchmark: false, quickstart: false });
  expect(groups(main)).toEqual([...CI_GROUPS]);
  expect(main.core).toBe(true);
  // Every job on the workflow's own nightly and manual runs.
  expect(read(".github/workflows/checks.yml")).toContain("schedule:");
});
