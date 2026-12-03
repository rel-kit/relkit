/**
 * Runs the pull request workflow (checks.yml) on this machine with act (https://nektosact.com), on the
 * committed HEAD. It works on a clone of HEAD, so uncommitted and ignored files cannot make it pass.
 *
 *   bun scripts/ci-local.ts              the jobs the pull request would run, one at a time
 *   bun scripts/ci-local.ts --all        every job, as on main
 *   bun scripts/ci-local.ts static       the named jobs (and the jobs they need)
 *   bun scripts/ci-local.ts --list       the jobs
 *
 * No secret, token or .env file reaches the jobs, and no job publishes anything. Dependency review
 * needs GitHub and is skipped. Needs Docker and act.
 */
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const WORKFLOW = ".github/workflows/checks.yml";
const IMAGE = "ghcr.io/catthehacker/ubuntu:act-24.04";
/** Port of act's artifact server, which the job containers reach through Docker's host name. */
const ARTIFACT_PORT = "34567";
/** Upload action act's artifact server understands; it rejects a field the workflows' newer one sends. */
const UPLOAD = { tag: "v4.6.2", commit: "ea165f8d65b6e75b540449e92b4886f43607fa02" };
const CACHE = join(homedir(), ".cache", "act");
const root = resolve(import.meta.dir, "..");

/**
 * Builds the pull request event the jobs read.
 * @param base - Base commit. @param head - Tested commit. @param branch - Head branch. @returns The event payload.
 */
export function pullRequestEvent(
  base: string,
  head: string,
  branch: string,
): Record<string, unknown> {
  return {
    action: "synchronize",
    number: 0,
    // A repository that is not public skips the dependency review, which only GitHub can run.
    repository: { full_name: "rel-kit/relkit", visibility: "private", default_branch: "main" },
    pull_request: {
      number: 0,
      title: "Local run",
      user: { login: "local" },
      base: { sha: base, ref: "main" },
      head: { sha: head, ref: branch, repo: { full_name: "rel-kit/relkit" } },
    },
  };
}

/**
 * Removes the checkouts of the pull request's head commit, which is not on GitHub yet: act copies the
 * local clone for a checkout that names no ref. @param workflow - Workflow source. @returns The copy.
 */
export function localCheckouts(workflow: string): string {
  return workflow.replace(/^ +ref: \$\{\{ github\.event\.pull_request\.head\.sha \}\}\n/gmu, "");
}

/**
 * Makes the scope job select every job. @param workflow - Workflow source. @returns The copy.
 */
export function everyJob(workflow: string): string {
  return workflow.replace(
    'bun scripts/ci-scope.ts < "$RUNNER_TEMP/changed-paths"',
    "bun scripts/ci-scope.ts --all",
  );
}

/** Runs a command and returns its trimmed output; throws with its error output when it fails. */
function output(command: readonly string[], cwd: string): string {
  const result = Bun.spawnSync([...command], { cwd });
  if (result.exitCode !== 0)
    throw new Error(`${command.join(" ")} failed: ${result.stderr.toString().trim()}`);
  return result.stdout.toString().trim();
}

/** Clones HEAD with the origin address and the refs the jobs compare. @returns What the event names. */
function cloneHead(clone: string): { base: string; head: string; branch: string } {
  const head = output(["git", "rev-parse", "HEAD"], root);
  const base = output(["git", "merge-base", "origin/main", "HEAD"], root);
  const branch = output(["git", "rev-parse", "--abbrev-ref", "HEAD"], root);
  output(["git", "clone", "--quiet", "--no-hardlinks", root, clone], root);
  output(["git", "checkout", "--quiet", "--detach", head], clone);
  output(["git", "update-ref", "refs/remotes/origin/main", base], clone);
  output(["git", "remote", "set-url", "origin", "https://github.com/rel-kit/relkit.git"], clone);
  return { base, head, branch };
}

/**
 * Fetches the upload action once. @param workflow - Workflow source, which names the replaced version.
 * @returns act's replacement, `<action>@<ref>=<directory>`.
 */
function uploadAction(workflow: string): string {
  const used = /actions\/upload-artifact@([a-f0-9]{40})/u.exec(workflow)?.[0];
  if (used === undefined) throw new Error(`${WORKFLOW} pins no actions/upload-artifact`);
  const directory = join(CACHE, `relkit-upload-artifact-${UPLOAD.tag}`);
  if (!existsSync(directory)) {
    const url = "https://github.com/actions/upload-artifact";
    output(
      ["git", "clone", "--quiet", "--depth", "1", "--branch", UPLOAD.tag, url, directory],
      root,
    );
  }
  const commit = output(["git", "rev-parse", "HEAD"], directory);
  if (commit !== UPLOAD.commit) throw new Error(`${directory} is ${commit}, not ${UPLOAD.commit}`);
  return `${used}=${directory}`;
}

async function main(args: readonly string[]): Promise<number> {
  output(["act", "--version"], root);
  if (args.includes("--list")) {
    const list = Bun.spawn(["act", "pull_request", "-W", WORKFLOW, "--list"], {
      cwd: root,
      stdio: ["ignore", "inherit", "inherit"],
    });
    return list.exited;
  }
  output(["docker", "info"], root);
  const dirty = output(["git", "status", "--porcelain", "--untracked-files=no"], root);
  if (dirty !== "") console.warn("Uncommitted changes are not part of this run.");
  const work = await mkdtemp(join(tmpdir(), "relkit-ci-local-"));
  try {
    const clone = join(work, "relkit");
    const { base, head, branch } = cloneHead(clone);
    const event = join(work, "event.json");
    await writeFile(event, JSON.stringify(pullRequestEvent(base, head, branch)));
    const workflow = join(work, "checks.yml");
    const source = await readFile(join(clone, WORKFLOW), "utf8");
    const all = args.includes("--all");
    await writeFile(workflow, localCheckouts(all ? everyJob(source) : source));
    const empty = join(work, "empty");
    await writeFile(empty, "");
    // The artifact server fails to list the artifacts of a run (act's run ID is 1) without a directory.
    await mkdir(join(work, "artifacts", "1"), { recursive: true });
    const named = args.filter((arg) => !arg.startsWith("--"));
    const jobs = named.length === 0 ? [[]] : named.map((job) => ["--job", job]);
    const failed: string[] = [];
    console.log(
      `Jobs: ${named.length > 0 ? named.join(", ") : all ? "every job" : "those the changed paths need"}`,
    );
    for (const job of jobs) {
      const run = Bun.spawn(
        [
          ...["act", "pull_request", "-W", workflow, "--eventpath", event, ...job],
          ...["-P", `ubuntu-24.04=${IMAGE}`, "--pull=false", "--concurrent-jobs", "1", "--rm"],
          // The container's first process reaps stopped processes, as a runner's does.
          ...["--container-options", "--init"],
          ...["--env-file", empty, "--secret-file", empty, "--var-file", empty],
          ...["--artifact-server-path", join(work, "artifacts"), "--no-cache-server"],
          ...["--artifact-server-addr", "127.0.0.1", "--artifact-server-port", ARTIFACT_PORT],
          ...["--action-cache-path", CACHE, "--local-repository", uploadAction(source)],
        ],
        {
          cwd: clone,
          stdio: ["ignore", "inherit", "inherit"],
          env: {
            ...process.env,
            ACTIONS_RUNTIME_URL: `http://host.docker.internal:${ARTIFACT_PORT}/`,
          },
        },
      );
      if ((await run.exited) !== 0) failed.push(job[1] ?? "the pull request run");
    }
    console.log(failed.length === 0 ? `Passed on ${head}.` : `Failed: ${failed.join(", ")}.`);
    return failed.length === 0 ? 0 : 1;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
