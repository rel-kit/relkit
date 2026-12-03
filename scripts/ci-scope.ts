/**
 * Selects the CI jobs a pull request needs from the paths it changes and prints them as workflow
 * outputs. Every other run (main, a manual run) needs every job. `tests/unit/ci-scope.test.ts` checks
 * that each job of checks.yml follows one of these outputs or always runs.
 *
 *   git diff --name-only --no-renames "$BASE_SHA" "$HEAD_SHA" | bun scripts/ci-scope.ts
 *   bun scripts/ci-scope.ts --all
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CI_GROUPS,
  CI_GROUPS_BY_PATH,
  CREATION_PATHS,
  QUICKSTART_PATHS,
  WORKFLOW_PATHS,
  type CiGroup,
} from "./ci-scope-table.js";
import { selectCore } from "./core-selection.js";
import { versionOnlyRelease } from "./release-pr-scope.js";

/** Jobs one run needs. Every field is a workflow output of the same name in snake case. */
export interface CiScope {
  /** Every job, including the measurements; only such a run can verify a release. */
  readonly full: boolean;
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
  for (const path of paths) {
    const row = CI_GROUPS_BY_PATH.find(([pattern]) => pattern.test(path));
    if (row === undefined) full = true;
    else for (const group of row[1]) needs.add(group);
  }
  const groups = Object.fromEntries(
    CI_GROUPS.map((group) => [group, full || needs.has(group)]),
  ) as Record<CiGroup, boolean>;
  if (versionOnly) groups.docs = false;
  const selection = selectCore(root, pull === undefined || paths.length === 0 ? undefined : paths);
  return {
    full,
    versionOnly,
    groups,
    core: full || groups.container || selection.suites.length > 0,
    suites: selection.suites,
    coreTests: selection.coreTests,
    // Main and manual runs leave creation to the nightly canary.
    creation: pull !== undefined && paths.some((path) => CREATION_PATHS.test(path)),
    workflows:
      pull === undefined || paths.length === 0 || paths.some((path) => WORKFLOW_PATHS.test(path)),
    quickstart:
      pull === undefined ||
      paths.length === 0 ||
      (!versionOnly && paths.some((path) => QUICKSTART_PATHS.test(path))),
  };
}

/** @param scope - Selection. @returns Its workflow output lines. */
export function outputLines(scope: CiScope): readonly string[] {
  return [
    `full=${scope.full}`,
    `version_only=${scope.versionOnly}`,
    ...CI_GROUPS.map((group) => `${group}=${scope.groups[group]}`),
    `core=${scope.core}`,
    `suites=${JSON.stringify(scope.suites)}`,
    `core_tests=${scope.coreTests.join(",")}`,
    `creation=${scope.creation}`,
    `quickstart=${scope.quickstart}`,
    `workflows=${scope.workflows}`,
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
  console.log(outputLines(ciScope(join(import.meta.dir, ".."), pull)).join("\n"));
}
