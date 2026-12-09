/**
 * Runs the pull request workflow (checks.yml) on this machine with act (https://nektosact.com), on the
 * committed HEAD. It works on a clone of HEAD, so uncommitted and ignored files cannot make it pass.
 *
 *   bun scripts/ci-local.ts              the jobs every pull request runs; minutes, not an hour
 *   bun scripts/ci-local.ts --full       the jobs this pull request runs, one at a time
 *   bun scripts/ci-local.ts --all        every job, as on main, one at a time
 *   bun scripts/ci-local.ts static       the named jobs (and the jobs they need)
 *   bun scripts/ci-local.ts --list       the jobs
 *
 * No secret, token or .env file reaches the jobs, and no job publishes anything. Left to GitHub:
 * dependency review, the development-loop benchmark (it measures a quiet runner), and the feature
 * suites and the inspector container (a job container reaches neither the ports nor the files of the
 * containers it starts with Docker Desktop). Needs Docker and act.
 */
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const WORKFLOW = ".github/workflows/checks.yml";
const IMAGE = "ghcr.io/catthehacker/ubuntu:act-24.04";
/** Upload action act's artifact server understands; it rejects a field the workflows' newer one sends. */
const UPLOAD = { tag: "v4.6.2", commit: "ea165f8d65b6e75b540449e92b4886f43607fa02" };
const JOBS = {
  base: "those every pull request runs; --full adds those the changed paths need",
  full: "those the changed paths need",
  all: "every job",
} as const;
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
 * Makes the scope job select other jobs.
 * @param workflow - Workflow source. @param mode - Every job, or only those that always run.
 * @returns The copy.
 */
export function selectJobs(workflow: string, mode: "all" | "base"): string {
  const command = "bun scripts/ci-scope.ts";
  return workflow.replace(
    `${command} < "$RUNNER_TEMP/changed-paths"`,
    mode === "all" ? `${command} --all` : `${command} --base < "$RUNNER_TEMP/changed-paths"`,
  );
}

/** Conditions of the jobs the local run leaves to GitHub, by reusable workflow. */
const LEFT_OUT: Readonly<Record<string, readonly string[]>> = {
  // The replica harnesses publish container ports on the host, which a job container cannot reach.
  ".github/workflows/core-runtimes.yml": [
    "if: inputs.suites != '[]'",
    "if: contains(fromJSON(inputs.suites), 'database-replicas')",
    "if: inputs.container",
  ],
  ".github/workflows/release-readiness.yml": [
    "if: ${{ !inputs.version_only && !inputs.packaging_only && inputs.benchmark }}",
    // Publishes container ports on the host, which a job container cannot reach.
    "if: ${{ !inputs.packaging_only && !inputs.version_only }}",
  ],
};

/**
 * Runs the legs of every matrix one after another, which `--concurrent-jobs` does not do, and leaves
 * out the jobs a machine like this cannot run. @param workflow - Source. @param path - Its path.
 * @returns The copy.
 */
export function localJobs(workflow: string, path: string): string {
  const copy = workflow.replace(
    /^( +)fail-fast: false\n(?! +max-parallel: )/gmu,
    "$1fail-fast: false\n$1max-parallel: 1\n",
  );
  // The tests of this file run inside the local run too, on the changed workflows.
  return (LEFT_OUT[path] ?? []).reduce((text, condition) => {
    const skipped = condition.replace(/^if: (\$\{\{ )?/u, "$&false && ");
    if (text.includes(skipped)) return text;
    if (!text.includes(condition)) throw new Error(`${path} has no "${condition}"`);
    return text.replace(condition, skipped);
  }, copy);
}

/** Warns when the jobs, which install the workspace many times, may fill Docker's disk. */
function warnAboutDisk(): void {
  const df = ["docker", "run", "--rm", "--entrypoint", "df", IMAGE, "--output=avail", "-BG", "/"];
  const free = Number(/(\d+)G/u.exec(output(df, root))?.[1]);
  if (free < 15)
    console.warn(`Docker has ${free} GB free; a run of every job needs about 15 GB to succeed.`);
}

/** Commits the local form of the reusable workflows to the clone. */
async function changeWorkflows(clone: string): Promise<void> {
  const list = output(["git", "ls-files", ".github/workflows/*.yml"], clone).split("\n");
  for (const path of list) {
    const file = join(clone, path);
    await writeFile(file, localJobs(await readFile(file, "utf8"), path));
  }
  const author = ["-c", "user.name=ci-local", "-c", "user.email=ci-local@localhost"];
  output(["git", ...author, "commit", "--quiet", "--all", "--message", "ci: local run"], clone);
}

/** @returns A free port for act's artifact server, which the jobs reach through Docker's host name. */
function freePort(): string {
  const server = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  server.stop(true);
  return String(server.port);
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
  const named = args.filter((arg) => !arg.startsWith("--"));
  // A named job may be any job.
  const mode = args.includes("--all")
    ? "all"
    : args.includes("--full") || named.length > 0
      ? "full"
      : "base";
  if (mode !== "base") warnAboutDisk();
  const work = await mkdtemp(join(tmpdir(), "relkit-ci-local-"));
  try {
    const clone = join(work, "relkit");
    const { base, head, branch } = cloneHead(clone);
    await changeWorkflows(clone);
    const event = join(work, "event.json");
    await writeFile(event, JSON.stringify(pullRequestEvent(base, head, branch)));
    const workflow = join(work, "checks.yml");
    const source = await readFile(join(clone, WORKFLOW), "utf8");
    await writeFile(workflow, localCheckouts(mode === "full" ? source : selectJobs(source, mode)));
    const empty = join(work, "empty");
    await writeFile(empty, "");
    // The artifact server fails to list the artifacts of a run (act's run ID is 1) without a directory.
    await mkdir(join(work, "artifacts", "1"), { recursive: true });
    const jobs = named.length === 0 ? [[]] : named.map((job) => ["--job", job]);
    const port = freePort();
    const failed: string[] = [];
    console.log(`Jobs: ${named.length > 0 ? named.join(", ") : JOBS[mode]}`);
    for (const job of jobs) {
      const run = Bun.spawn(
        [
          ...["act", "pull_request", "-W", workflow, "--eventpath", event, ...job],
          ...[
            "-P",
            `ubuntu-24.04=${IMAGE}`,
            "--pull=false",
            "--concurrent-jobs",
            mode === "base" ? "2" : "1",
            "--rm",
          ],
          // The container's first process reaps stopped processes, as a runner's does.
          ...["--container-options", "--init"],
          ...["--env-file", empty, "--secret-file", empty, "--var-file", empty],
          ...["--artifact-server-path", join(work, "artifacts"), "--no-cache-server"],
          ...["--artifact-server-addr", "127.0.0.1", "--artifact-server-port", port],
          ...["--action-cache-path", CACHE, "--local-repository", uploadAction(source)],
        ],
        {
          cwd: clone,
          stdio: ["ignore", "inherit", "inherit"],
          env: {
            ...process.env,
            ACTIONS_RUNTIME_URL: `http://host.docker.internal:${port}/`,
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
