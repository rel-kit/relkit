/**
 * Refuses a release whose commit the nightly Core run does not cover: the latest completed run of
 * core-nightly.yml on main that tested its Core code has to be green. A run at the release commit or
 * an ancestor counts, and no commit after it may change a Core path; the commit that only versions the
 * packages is not such a change. A run at a later commit counts when no commit between the release
 * and it changes a Core path, so that a fix outside Core after the version commit can be tested.
 *
 *   GH_TOKEN=... GITHUB_REPOSITORY=owner/name RELEASE_SHA=<sha> bun scripts/release-core-nightly.ts
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { isCorePath } from "./core-selection.js";
import { versionsPackages } from "./release-pr-scope.js";

/** Workflow whose runs the gate reads. */
export const CORE_NIGHTLY_WORKFLOW = "core-nightly.yml";

/** One completed run, newest first in a list. */
export interface NightlyRun {
  readonly id: number;
  readonly headSha: string;
  readonly conclusion: string;
  readonly url: string;
}

/** Paths of one commit between the run and the release. */
export interface CommitPaths {
  readonly sha: string;
  readonly paths: readonly string[];
}

/** History lookups, injectable for tests. */
export interface ReleaseHistory {
  /** Whether `ancestor` is the commit itself or one of its ancestors. */
  readonly reaches: (ancestor: string, commit: string) => boolean;
  readonly commitsBetween: (ancestor: string, commit: string) => readonly CommitPaths[];
}

/** The gate's decision with the sentence it prints. */
export interface NightlyDecision {
  readonly accepted: boolean;
  readonly reason: string;
}

/**
 * Decides whether the nightly runs cover a release commit.
 * @param sha - Release commit. @param runs - Completed runs on main, newest first.
 * @param history - Git lookups.
 */
export function coreNightlyDecision(
  sha: string,
  runs: readonly NightlyRun[],
  history: ReleaseHistory,
): NightlyDecision {
  const run = runs.find(
    (candidate) =>
      history.reaches(candidate.headSha, sha) ||
      (history.reaches(sha, candidate.headSha) && !changesCore(sha, candidate.headSha, history)),
  );
  if (run === undefined) return refuse(`no completed ${CORE_NIGHTLY_WORKFLOW} run covers ${sha}`);
  if (run.conclusion !== "success")
    return refuse(`the latest run ${run.id} ended with ${run.conclusion}: ${run.url}`);
  // Empty for a later run, whose commits were checked above.
  for (const commit of history.commitsBetween(run.headSha, sha)) {
    if (versionsPackages(commit.paths)) continue;
    const changed = commit.paths.find(isCorePath);
    if (changed !== undefined)
      return refuse(
        `the latest run ${run.id} (${run.url}) tested ${run.headSha}, and ${commit.sha} changed ${changed} after it`,
      );
  }
  return { accepted: true, reason: `Core nightly run ${run.id} covers ${sha}: ${run.url}` };
}

/**
 * @returns Whether a commit after `from`, up to `to`, changes a Core path. A commit that versions the
 * packages counts here: it starts another release.
 */
function changesCore(from: string, to: string, history: ReleaseHistory): boolean {
  return history.commitsBetween(from, to).some(({ paths }) => paths.some(isCorePath));
}

function refuse(cause: string): NightlyDecision {
  return {
    accepted: false,
    reason: `The release is refused: ${cause}. Run "gh workflow run ${CORE_NIGHTLY_WORKFLOW} --ref main", and re-run this release when it is green.`,
  };
}

/** Runs git in the checkout, which has the full history. */
const git = (...args: string[]): string => execFileSync("git", args, { encoding: "utf8" }).trim();

/** @returns Lookups in this checkout's history. */
export function gitHistory(): ReleaseHistory {
  return {
    reaches: (ancestor, commit) => {
      try {
        git("merge-base", "--is-ancestor", ancestor, commit);
        return true;
      } catch {
        return false;
      }
    },
    commitsBetween: (ancestor, commit) =>
      git("rev-list", "--no-merges", `${ancestor}..${commit}`)
        .split("\n")
        .filter((sha) => sha !== "")
        .map((sha) => ({
          sha,
          paths: git("diff-tree", "--no-commit-id", "--name-only", "-r", sha).split("\n"),
        })),
  };
}

if (import.meta.main) {
  const repository = process.env.GITHUB_REPOSITORY ?? "";
  const sha = process.env.RELEASE_SHA ?? "";
  assert.match(repository, /^[\w.-]+\/[\w.-]+$/);
  assert.match(sha, /^[a-f0-9]{40}$/);
  const answer = JSON.parse(
    execFileSync(
      "gh",
      [
        "api",
        `/repos/${repository}/actions/workflows/${CORE_NIGHTLY_WORKFLOW}/runs?branch=main&status=completed&per_page=50`,
      ],
      { encoding: "utf8", timeout: 30_000, maxBuffer: 16 * 1024 * 1024 },
    ),
  ) as {
    readonly workflow_runs: readonly {
      id: number;
      head_sha: string;
      conclusion: string;
      html_url: string;
      event: string;
    }[];
  };
  const runs = answer.workflow_runs
    .filter(({ event }) => event === "schedule" || event === "workflow_dispatch")
    .map((run) => ({
      id: run.id,
      headSha: run.head_sha,
      conclusion: run.conclusion,
      url: run.html_url,
    }));
  const decision = coreNightlyDecision(sha, runs, gitHistory());
  console.log(decision.accepted ? decision.reason : `::error::${decision.reason}`);
  if (!decision.accepted) process.exit(1);
}
