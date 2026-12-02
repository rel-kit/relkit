/**
 * Refuses a release without its development-loop measurements: the two committed reports, from the
 * reference machine and from the GitHub runner, have to be valid, hold every benchmark size and
 * measure the code that is released, and the reference machine's 100-function budgets have to hold.
 * A report measures the released code when nothing that the benchmark builds differs between its
 * commit and the release, apart from a commit that only versions the packages. Trees are compared
 * and not histories, because a squash merge leaves the measured commit outside the release's history.
 *
 *   RELEASE_SHA=<sha> bun scripts/release-benchmarks.ts
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { refusals } from "./check-dev-loop-budgets.js";
import {
  BLOCKING_FUNCTIONS,
  budgetViolations,
  DEV_LOOP_BUDGETS,
} from "./dev-loop-benchmark/budgets.js";
import type { ContainerReport } from "./dev-loop-benchmark/container.types.js";
import { medianSizes } from "./dev-loop-benchmark/measurement.js";
import { versionsPackages } from "./release-pr-scope.js";

/** The reference machine's committed report; `RELEASE_CHECKLIST.md` names how it is written. */
export const REFERENCE_REPORT = "apps/docs/data/dev-loop-reference.json";
/** The GitHub runner's committed report of the same code. */
export const RUNNER_REPORT = "apps/docs/data/dev-loop-runner.json";

/** The machine whose measurement judges the budgets. Change it together with the machine. */
export const REFERENCE_MACHINE = { cpu: "Apple M1 Pro", cpus: 10, runner: "local" } as const;

/** Files the benchmark installs, builds or runs; tests and prose change no measurement. */
const MEASURED_PATHS: readonly RegExp[] = [
  /^(?:packages|integrations)\/(?!(?:[^/]+\/)+tests\/|.*\.md$)/u,
  /^patches\//u,
  /^(?:bun\.lock|bunfig\.toml|package\.json|turbo\.json|tsconfig[^/]*\.json)$/u,
  /^scripts\/(?:benchmark-dev-loop\.ts|dev-loop-benchmark\/)/u,
];

/** Lookups in the release's checkout, injectable for tests. */
export interface ReleaseTree {
  /** A file's text at a commit, or undefined when it does not exist there. */
  readonly read: (commit: string, path: string) => string | undefined;
  /** Whether a commit's tree is available, fetching it when needed. */
  readonly has: (commit: string) => boolean;
  /** Paths that differ between two commits' trees. */
  readonly differs: (from: string, to: string) => readonly string[];
  /** First parent of a commit. */
  readonly parent: (commit: string) => string;
}

/** @returns Whether a change to a path changes what the benchmark measures. */
export const isMeasuredPath = (path: string): boolean =>
  MEASURED_PATHS.some((pattern) => pattern.test(path));

/**
 * Finds what keeps a measurement of one commit from covering a release commit.
 * @param measured - Commit of the report. @param release - Commit to release. @param tree - Lookups.
 * @returns A sentence naming the commit and the path, or undefined when it is covered.
 */
export function uncovered(
  measured: string,
  release: string,
  tree: ReleaseTree,
): string | undefined {
  if (!tree.has(measured)) return `its commit ${measured} is not in the repository`;
  for (let commit = release; ; commit = tree.parent(commit)) {
    const changed = tree.differs(measured, commit).filter(isMeasuredPath);
    if (changed.length === 0) return undefined;
    const own = tree.differs(tree.parent(commit), commit);
    if (own.some(isMeasuredPath) && !versionsPackages(own))
      return `it measured ${measured}, and ${changed[0]} differs in ${commit}`;
  }
}

/** Why one report does not describe the release; the first reason is enough to refuse it. */
function reportProblems(
  path: string,
  sha: string,
  tree: ReleaseTree,
  judge: (report: ContainerReport) => readonly string[],
): string[] {
  const text = tree.read(sha, path);
  if (text === undefined) return [`${path}: no report at ${sha}`];
  let report: ContainerReport;
  try {
    report = JSON.parse(text) as ContainerReport;
  } catch {
    return [`${path}: not JSON`];
  }
  const of = (reasons: readonly string[]) => reasons.map((reason) => `${path}: ${reason}`);
  const invalid = refusals(report);
  if (invalid.length > 0) return of(invalid);
  const measuredSizes = DEV_LOOP_BUDGETS.filter(
    ({ functions }) =>
      !report.runs.every((run) => run.sizes.some((size) => size.functions === functions)),
  ).map(({ functions }) => `a run has no measurement for ${functions} functions`);
  if (measuredSizes.length > 0) return of(measuredSizes);
  if (report.subject !== "checkout") return of([`it measured ${report.subject}`]);
  if (!/^[a-f0-9]{40}$/u.test(report.commit ?? "")) return of(["it names no commit"]);
  const gap = uncovered(report.commit!, sha, tree);
  return of([...(gap === undefined ? [] : [gap]), ...judge(report)]);
}

/** The budgets that block, judged on the reference machine only. */
function referenceProblems(report: ContainerReport): string[] {
  const { cpu, cpus, runner } = REFERENCE_MACHINE;
  const { host } = report;
  if (host.cpu !== cpu || host.cpus !== cpus || host.runner !== runner)
    return [
      `measured on ${host.cpu}, ${host.cpus} cores (${host.runner}), not on the reference machine (${cpu}, ${cpus} cores)`,
    ];
  const sizes = medianSizes(report.runs).filter((size) => size.functions === BLOCKING_FUNCTIONS);
  return budgetViolations(sizes, host)
    .filter(({ blocking }) => blocking)
    .map(({ message }) => `budget missed: ${message}`);
}

/** @returns Whether a report comes from a GitHub runner, whose values are shown and not judged. */
const runnerProblems = ({ host }: ContainerReport): string[] =>
  host.runner.startsWith("github-actions ") ? [] : [`measured on ${host.runner}, not on a runner`];

/**
 * Judges the committed measurements of a release commit.
 * @param sha - Commit to release. @param tree - Lookups.
 * @returns Why the release is refused; empty when it is measured.
 */
export function benchmarkProblems(sha: string, tree: ReleaseTree): string[] {
  return [
    ...reportProblems(REFERENCE_REPORT, sha, tree, referenceProblems),
    ...reportProblems(RUNNER_REPORT, sha, tree, runnerProblems),
  ];
}

const git = (...args: string[]): string =>
  execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });

/** @returns Whether a git command succeeds. */
function succeeds(...args: string[]): boolean {
  try {
    git(...args);
    return true;
  } catch {
    return false;
  }
}

/** @returns Lookups in this checkout, which has the full history of the release. */
export function gitTree(): ReleaseTree {
  return {
    read: (commit, path) =>
      succeeds("cat-file", "-e", `${commit}:${path}`)
        ? git("show", `${commit}:${path}`)
        : undefined,
    // The measured commit of a squashed pull request is only reachable from that pull request.
    has: (commit) =>
      succeeds("cat-file", "-e", `${commit}^{commit}`) ||
      (succeeds("fetch", "--no-tags", "origin", commit) &&
        succeeds("cat-file", "-e", `${commit}^{commit}`)),
    differs: (from, to) =>
      git("diff", "--name-only", "--no-renames", from, to)
        .split("\n")
        .filter((path) => path !== ""),
    parent: (commit) => git("rev-parse", `${commit}^1`).trim(),
  };
}

if (import.meta.main) {
  const sha = process.env.RELEASE_SHA ?? "";
  assert.match(sha, /^[a-f0-9]{40}$/);
  const problems = benchmarkProblems(sha, gitTree());
  for (const problem of problems) console.log(`::error::The release is refused: ${problem}.`);
  if (problems.length > 0) {
    console.log('Follow "Reference measurement" in RELEASE_CHECKLIST.md.');
    process.exit(1);
  }
  console.log(`The committed measurements cover ${sha}, and the 100-function budgets hold.`);
}
