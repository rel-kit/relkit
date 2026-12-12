/**
 * Selects the CI jobs a pull request needs from the paths it changes and prints them as workflow
 * outputs. Every other run (main, a manual run) needs every job. `tests/unit/ci-scope.test.ts` checks
 * that each job of checks.yml follows one of these outputs or always runs.
 *
 *   git diff --name-only --no-renames "$BASE_SHA" "$HEAD_SHA" | bun scripts/ci-scope.ts
 *   bun scripts/ci-scope.ts --all
 *   git diff ... | bun scripts/ci-scope.ts --base   only the jobs every pull request runs (ci-local.ts)
 *
 * With `CI_LANE=fast` (a pull request without the `ci:full` label) a pull request runs its fast lane
 * (`fastLane`); the run on main after the merge still runs every job. With `EVENT=push` the run on
 * main leaves out the benchmark and the quickstart (`mainPush`), which the nightly and manual runs keep.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CI_GROUPS,
  CI_GROUPS_BY_PATH,
  CREATION_PATHS,
  DOCUMENT_PATHS,
  NOT_MEASURED_PATHS,
  QUICKSTART_PATHS,
  WORKFLOW_PATHS,
  type CiGroup,
} from "./ci-scope-table.js";
import { selectCore } from "./core-selection.js";
import { versionOnlyRelease } from "./release-pr-scope.js";

/** Jobs one run needs. Every field is a workflow output of the same name in snake case. */
export interface CiScope {
  /** Every job but the benchmark, which `benchmark` selects. */
  readonly full: boolean;
  /** The development-loop benchmark. */
  readonly benchmark: boolean;
  /** Nothing was left out, so the run can verify a release. */
  readonly complete: boolean;
  /** The generated release pull request, which leaves out what its base commit already ran. */
  readonly versionOnly: boolean;
  readonly groups: Readonly<Record<CiGroup, boolean>>;
  /** Any job of core-runtimes.yml. */
  readonly core: boolean;
  readonly suites: readonly string[];
  readonly coreTests: readonly string[];
  readonly creation: boolean;
  readonly quickstart: boolean;
  /** actionlint and zizmor. */
  readonly workflows: boolean;
  /** A path outside DOCUMENT_PATHS changed: the type-checks and the focused tests run. */
  readonly code: boolean;
}

/** What a pull request run knows; undefined for every other run. */
export interface PullRequest {
  readonly paths: readonly string[];
  readonly headRef: string;
  readonly headRepository: string;
  readonly repository: string;
}

/**
 * Selects the jobs of a run.
 * @param root - Repository root, whose `runtime-features.sh` names the Core suites.
 * @param pull - The pull request, or undefined for a run that needs every job.
 * @returns The selection; a path that no row names, or an empty diff, selects every job.
 */
export function ciScope(root: string, pull: PullRequest | undefined): CiScope {
  const paths = pull?.paths ?? [];
  const versionOnly = pull !== undefined && versionOnlyRelease(pull);
  const needs = new Set<CiGroup>();
  let full = pull === undefined || versionOnly || paths.length === 0;
  let benchmark = full && !versionOnly;
  for (const path of paths) {
    const row = CI_GROUPS_BY_PATH.find(([pattern]) => pattern.test(path));
    if (row === undefined) {
      full = true;
      if (!versionOnly && !NOT_MEASURED_PATHS.some((pattern) => pattern.test(path)))
        benchmark = true;
    } else for (const group of row[1]) needs.add(group);
  }
  const groups = Object.fromEntries(
    CI_GROUPS.map((group) => [group, full || needs.has(group)]),
  ) as Record<CiGroup, boolean>;
  if (versionOnly) groups.docs = false;
  const selection = selectCore(root, pull === undefined || paths.length === 0 ? undefined : paths);
  return {
    full,
    benchmark,
    complete: full && (benchmark || versionOnly),
    versionOnly,
    groups,
    core: full || groups.container || selection.suites.length > 0,
    suites: selection.suites,
    coreTests: selection.coreTests,
    // Main and manual runs leave creation to the nightly canary.
    creation: pull !== undefined && paths.some((path) => CREATION_PATHS.test(path)),
    workflows:
      pull === undefined || paths.length === 0 || paths.some((path) => WORKFLOW_PATHS.test(path)),
    code:
      pull === undefined ||
      paths.length === 0 ||
      paths.some((path) => !DOCUMENT_PATHS.some((pattern) => pattern.test(path))),
    quickstart:
      pull === undefined ||
      paths.length === 0 ||
      (!versionOnly && paths.some((path) => QUICKSTART_PATHS.test(path))),
  };
}

/**
 * Leaves out every job that follows the scope, for a quick local run.
 * @param scope - Selection. @returns The jobs that always run, and the workflow checks it selects.
 */
export function baseScope(scope: CiScope): CiScope {
  const groups = Object.fromEntries(CI_GROUPS.map((group) => [group, false]));
  return {
    ...scope,
    ...{ full: false, benchmark: false, complete: false, core: false, creation: false },
    ...{ quickstart: false, groups: groups as Record<CiGroup, boolean> },
  };
}

/** Database jobs a change below `integrations/packages/<group>/` keeps in the fast lane. */
const DATABASE_GROUPS = ["postgres", "mysql", "mongodb"] as const;

/**
 * The fast lane of a pull request: the jobs every pull request runs, the workflow checks, and the
 * database job of a changed database package. The heavy jobs (Core runtimes, creation, packaging,
 * docs installations, quickstart, benchmark) run on main after the merge, nightly, and on a pull
 * request labelled `ci:full`. The version-only release pull request keeps its selection, because
 * publishing reads its tested tree.
 * @param scope - Selection. @param paths - Changed paths. @returns The fast selection.
 */
export function fastLane(scope: CiScope, paths: readonly string[]): CiScope {
  if (scope.versionOnly) return scope;
  const base = baseScope(scope);
  const groups: Record<CiGroup, boolean> = { ...base.groups };
  for (const group of DATABASE_GROUPS)
    groups[group] =
      scope.groups[group] &&
      paths.some((path) => path.startsWith(`integrations/packages/${group}/`));
  return { ...base, groups };
}

/**
 * The run of a push to main: every job but the development-loop benchmark and the contributor
 * quickstart, the two longest. Release reads neither: it needs a passing main run, and the reference
 * benchmark comes from a manual run (RELEASE_CHECKLIST.md). The nightly and manual runs keep both.
 * @param scope - Selection. @returns The selection without them.
 */
export function mainPush(scope: CiScope): CiScope {
  return { ...scope, benchmark: false, quickstart: false };
}

/** @param scope - Selection. @returns Its workflow output lines. */
export function outputLines(scope: CiScope): readonly string[] {
  return [
    `full=${scope.full}`,
    `benchmark=${scope.benchmark}`,
    `complete=${scope.complete}`,
    `version_only=${scope.versionOnly}`,
    ...CI_GROUPS.map((group) => `${group}=${scope.groups[group]}`),
    `core=${scope.core}`,
    `suites=${JSON.stringify(scope.suites)}`,
    `core_tests=${scope.coreTests.join(",")}`,
    `creation=${scope.creation}`,
    `quickstart=${scope.quickstart}`,
    `workflows=${scope.workflows}`,
    `code=${scope.code}`,
  ];
}

if (import.meta.main) {
  const pull = process.argv.includes("--all")
    ? undefined
    : {
        paths: readFileSync(0, "utf8")
          .split("\n")
          .filter((path) => path !== ""),
        headRef: process.env.HEAD_REF ?? "",
        headRepository: process.env.HEAD_REPOSITORY ?? "",
        repository: process.env.GITHUB_REPOSITORY ?? "",
      };
  const selected = ciScope(join(import.meta.dir, ".."), pull);
  const scope =
    pull !== undefined && process.env.CI_LANE === "fast"
      ? fastLane(selected, pull.paths)
      : pull === undefined && process.env.EVENT === "push"
        ? mainPush(selected)
        : selected;
  const printed = process.argv.includes("--base") ? baseScope(scope) : scope;
  console.log(outputLines(printed).join("\n"));
}
