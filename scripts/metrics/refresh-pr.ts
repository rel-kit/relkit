/**
 * Proposes the weekly metrics report to the metrics page. Compares the report with
 * `apps/docs/data/metrics.json`; when a metric's status changed or a value moved by more than ten
 * percent, it writes the data file and the pages generated from it on one branch and opens the metrics pull
 * request, or updates the one already open.
 *
 *   bun scripts/metrics/refresh-pr.ts --report <metrics.json> [--run-url <url>] [--remote <url>]
 *     [--dry-run [--open-pr <number>]]
 *
 * `--dry-run` changes nothing and runs no git or gh command: it prints the plan, the commands it
 * would run and the pull request body. `--open-pr` answers the open pull request lookup for the dry
 * run; without it the dry run assumes none is open.
 */
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { format } from "prettier";
import {
  metricChanges,
  PULL_REQUEST_TITLE,
  pullRequestBody,
  type MetricChange,
} from "./compare.js";
import { criteriaSnippet } from "./criteria.js";
import { metricsSnippetFor, readMetricsReport } from "./render.js";
import type { MetricsReport } from "./types.js";

/** Branch the one metrics pull request lives on. */
export const METRICS_BRANCH = "metrics/refresh";
/** Data file the docs build renders, relative to the repository root. */
export const DATA_FILE = "apps/docs/data/metrics.json";
/** Generated page snippet, relative to the repository root. */
export const SNIPPET_FILE = "apps/docs/content/_snippets/generated/metrics.mdx";

/** Generated status of the 1.0 criteria, built from the same data. */
export const CRITERIA_FILE = "apps/docs/content/_snippets/generated/criteria.mdx";

const root = resolve(import.meta.dir, "../..");

/** The files and pull request a refresh proposes. */
export interface RefreshPlan {
  readonly changes: readonly MetricChange[];
  readonly files: readonly { readonly path: string; readonly content: string }[];
  readonly title: string;
  readonly body: string;
}

/** Runs one command and returns its standard output; `input` is its standard input. */
export type Run = (command: string, args: readonly string[], input?: string) => Promise<string>;

/**
 * Formats generated MDX the way the docs generator does.
 * @param value - Snippet source.
 * @returns Formatted snippet.
 */
async function formatSnippet(value: string): Promise<string> {
  const options = {
    parser: "mdx",
    printWidth: 100,
    semi: true,
    singleQuote: false,
    trailingComma: "all",
  } as const;
  return format(await format(value, options), options);
}

/**
 * Plans the refresh.
 * @param page - Report the page renders now.
 * @param report - Report the weekly run built.
 * @param runUrl - Link to the run, when known.
 * @returns The changes, the files to write and the pull request text; no files when nothing changed.
 */
export async function refreshPlan(
  page: MetricsReport,
  report: MetricsReport,
  runUrl: string | undefined,
): Promise<RefreshPlan> {
  const changes = metricChanges(page, report);
  const files =
    changes.length === 0
      ? []
      : [
          { path: DATA_FILE, content: `${JSON.stringify(report, undefined, 2)}\n` },
          {
            path: SNIPPET_FILE,
            content: await formatSnippet(metricsSnippetFor(report, "fallback")),
          },
          { path: CRITERIA_FILE, content: await formatSnippet(criteriaSnippet(root, report)) },
        ];
  return {
    changes,
    files,
    title: PULL_REQUEST_TITLE,
    body: pullRequestBody(report, changes, runUrl),
  };
}

/** What the refresh did, or would do in a dry run. */
export interface RefreshOutcome {
  readonly action: "none" | "opened" | "updated";
  readonly pullRequest: number | undefined;
}

/**
 * Commits the plan on the metrics branch, pushes it and opens or updates the one pull request.
 * @param plan - Plan from {@link refreshPlan}.
 * @param run - Runs git and gh.
 * @param write - Writes one repository file.
 * @param remote - Remote to push to.
 * @returns Whether a pull request was opened or updated, and its number when known.
 */
export async function applyRefresh(
  plan: RefreshPlan,
  run: Run,
  write: (path: string, content: string) => Promise<void>,
  remote: string,
): Promise<RefreshOutcome> {
  if (plan.changes.length === 0) return { action: "none", pullRequest: undefined };
  await run("git", ["switch", "--force-create", METRICS_BRANCH]);
  for (const file of plan.files) await write(file.path, file.content);
  await run("git", ["add", ...plan.files.map((file) => file.path)]);
  await run("git", ["commit", "--message", plan.title]);
  await run("git", ["push", "--force", remote, `HEAD:refs/heads/${METRICS_BRANCH}`]);
  const open = (
    await run("gh", [
      "pr",
      "list",
      "--head",
      METRICS_BRANCH,
      "--base",
      "main",
      "--state",
      "open",
      "--json",
      "number",
      "--jq",
      ".[0].number // empty",
    ])
  ).trim();
  if (open !== "") {
    await run("gh", ["pr", "edit", open, "--title", plan.title, "--body-file", "-"], plan.body);
    return { action: "updated", pullRequest: Number(open) };
  }
  const created = await run(
    "gh",
    [
      "pr",
      "create",
      "--base",
      "main",
      "--head",
      METRICS_BRANCH,
      "--title",
      plan.title,
      "--body-file",
      "-",
    ],
    plan.body,
  );
  const number = /\/pull\/(\d+)/u.exec(created)?.[1];
  return { action: "opened", pullRequest: number === undefined ? undefined : Number(number) };
}

const execute: Run = async (command, args, input) => {
  const child = Bun.spawn([command, ...args], {
    stdin: input === undefined ? "ignore" : new Blob([input]),
    stdout: "pipe",
    stderr: "inherit",
  });
  const [output, code] = await Promise.all([new Response(child.stdout).text(), child.exited]);
  if (code !== 0) throw new Error(`${command} ${args.join(" ")} exited with ${code}`);
  return output;
};

function option(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) return undefined;
  const value = process.argv[index + 1];
  if (value === undefined || value.startsWith("--")) throw new Error(`--${name} needs a value`);
  return value;
}

async function main(): Promise<void> {
  const reportPath = option("report");
  if (reportPath === undefined) throw new Error("--report <metrics.json> is required");
  const plan = await refreshPlan(
    readMetricsReport(resolve(root, DATA_FILE)),
    readMetricsReport(resolve(reportPath)),
    option("run-url"),
  );
  const remote = option("remote") ?? "origin";
  if (!process.argv.includes("--dry-run")) {
    const outcome = await applyRefresh(
      plan,
      execute,
      (path, content) => writeFile(resolve(root, path), content),
      remote,
    );
    console.log(
      JSON.stringify({
        protocol: "relkit.metrics-refresh",
        ...outcome,
        changes: plan.changes.length,
      }),
    );
    return;
  }
  const commands: string[] = [];
  const openPr = option("open-pr") ?? "";
  const outcome = await applyRefresh(
    plan,
    async (command, args) => {
      commands.push([command, ...args].join(" "));
      return args[1] === "list" ? openPr : "";
    },
    async (path, content) => {
      commands.push(`write ${path} (${content.length} bytes)`);
    },
    remote,
  );
  console.log(
    JSON.stringify(
      { protocol: "relkit.metrics-refresh", dryRun: true, ...outcome, changes: plan.changes },
      undefined,
      2,
    ),
  );
  console.log(`\nCommands:\n${commands.map((line) => `  ${line}`).join("\n")}`);
  if (plan.changes.length > 0) console.log(`\nTitle: ${plan.title}\n\n${plan.body}`);
}

if (import.meta.main) await main();
