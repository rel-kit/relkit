/**
 * Keeps verification evidence out of the repository. Evidence-producing scripts write full reports
 * under the ignored `test-results/evidence` directory, CI uploads that directory as a workflow
 * artifact, and this script bundles the reports with the committed summaries into one release asset.
 * The repository keeps only the short Markdown summary rendered by {@link creationSummary}.
 *
 *   bun scripts/release-evidence.ts bundle --reports <dir> [--reports <dir>] --output <dir>
 */
import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { basename, join, relative, resolve } from "node:path";
import { NO_NODE_RUNS, nodeSummary, type NodeAssembly } from "./create-capability-node-summary.js";

/** Directory, relative to the repository root, that receives full reports. */
export const EVIDENCE_REPORTS = "test-results/evidence";

/** Committed directory that holds one creation summary per `create-relkit` release. */
export const CREATION_SUMMARIES = "docs/evidence/create-capabilities";

interface ReadinessReport {
  readonly version: number;
  readonly summary: {
    readonly runs: number;
    readonly medianMs: number;
    readonly p95Ms: number;
    readonly passed: boolean;
  };
  readonly readiness?: { readonly runs: number; readonly passed: boolean };
  readonly environment: {
    readonly bun: string;
    readonly platform: string;
    readonly arch: string;
    readonly cpu?: string;
  };
}

const seconds = (milliseconds: number) => `${(milliseconds / 1000).toFixed(2)} s`;

/** Reports of one more template, and the templates left out of the table with the reason. */
export interface OtherTemplates {
  readonly accepted: readonly {
    readonly template: string;
    readonly fresh: unknown;
    readonly restart: unknown;
  }[];
  readonly omitted: readonly { readonly template: string; readonly reason: string }[];
  /** The functional Node runs, when any ran. */
  readonly node?: NodeAssembly;
}

/**
 * Renders the committed summary of one creation certification.
 * @param release - `create-relkit` release the reports measured.
 * @param reports - Parsed fresh and restart readiness reports of the default `minimal` template.
 * @param location - Where the full reports are kept; defaults to the workflow artifact and release asset.
 * @param others - Other templates in the table, and those left out of it.
 * @returns Markdown that names where the full reports are.
 */
export function creationSummary(
  release: string,
  reports: { readonly fresh: unknown; readonly restart: unknown },
  location = "the workflow artifact of the run that measured them and in the GitHub release's `evidence-<version>.tar.gz`",
  others: OtherTemplates = { accepted: [], omitted: [] },
): string {
  const host = (reports.fresh as ReadinessReport).environment;
  return [
    `# create-relkit ${release} creation evidence`,
    "",
    `Packed \`minimal\` template with examples, \`bun dev\`, Bun ${host.bun} on ${host.platform}-${host.arch}${host.cpu ? ` (${host.cpu})` : ""}.`,
    "",
    "| Set | Runs | Readiness | Median | p95 | One-second target |",
    "| --- | ---- | --------- | ------ | --- | ----------------- |",
    ...(["fresh", "restart"] as const).map((set) => `| ${set} | ${row(reports[set])} |`),
    "",
    ...otherTemplates(others),
    "A template is tested on Bun when each of its 20 fresh and 20 restart starts of the packed project answered within 30 seconds; the one-second target does not decide it.",
    "",
    ...nodeSummary(others.node ?? NO_NODE_RUNS),
    `Full reports \`create-capabilities/${release}/fresh.json\` and \`restart.json\`${others.accepted.length > 0 ? `, and \`create-capabilities/${release}/<template>/\` for the other templates,` : ""}${(others.node?.accepted.length ?? 0) > 0 ? ` and \`create-capabilities/${release}/node-<major>/\` for the Node runs` : ""} are in ${location}.`,
    "",
  ].join("\n");
}

/** One summary row: runs, readiness, median, p95 and the one-second target. */
function row(value: unknown): string {
  const report = value as ReadinessReport;
  const ready = report.readiness?.passed ?? report.summary.passed;
  const target = report.summary.passed ? "met" : "missed";
  return `${report.summary.runs} | ${ready ? "passed" : "failed"} | ${seconds(report.summary.medianMs)} | ${seconds(report.summary.p95Ms)} | ${target}`;
}

/** Rows of the other tested templates, then the templates left out with their reason. */
function otherTemplates(others: OtherTemplates): string[] {
  const lines: string[] = [];
  if (others.accepted.length > 0)
    lines.push(
      "Other tested templates, with examples, `bun dev`, each measured by its own CI job:",
      "",
      "| Template | Set | Host | Runs | Readiness | Median | p95 | One-second target |",
      "| -------- | --- | ---- | ---- | --------- | ------ | --- | ----------------- |",
      ...others.accepted.flatMap((item) =>
        (["fresh", "restart"] as const).map((set) => {
          const environment = (item[set] as ReadinessReport).environment;
          return `| ${item.template} | ${set} | ${environment.platform}-${environment.arch} | ${row(item[set])} |`;
        }),
      ),
      "",
    );
  if (others.omitted.length > 0)
    lines.push(
      "Not tested on Bun for this release, so creating them prints `RELKIT_CREATE_UNTESTED`:",
      "",
      ...others.omitted.map((item) => `- \`${item.template}\`: ${item.reason}`),
      "",
    );
  return lines;
}

async function files(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    },
  );
  const nested = await Promise.all(
    entries.map((entry) =>
      entry.isDirectory() ? files(join(directory, entry.name)) : [join(directory, entry.name)],
    ),
  );
  return nested.flat().sort();
}

/**
 * Bundles full reports and the committed summaries into `evidence-<version>.tar.gz`.
 * @param options - Repository root, release batch version, report directories and output directory.
 * @returns The archive path and the number of files it holds.
 * @throws When no report directory holds a file.
 */
export async function bundleEvidence(options: {
  readonly root: string;
  readonly version: string;
  readonly reports: readonly string[];
  readonly output: string;
}): Promise<{ readonly archive: string; readonly files: number }> {
  const name = `evidence-${options.version}`;
  const staging = join(options.output, name);
  await rm(staging, { recursive: true, force: true });
  let count = 0;
  for (const directory of options.reports) {
    for (const path of await files(directory)) {
      const target = join(staging, "reports", basename(directory), relative(directory, path));
      await cp(path, target);
      count += 1;
    }
  }
  if (count === 0) throw new Error(`No evidence reports found in ${options.reports.join(", ")}`);
  await mkdir(join(staging, "summaries"), { recursive: true });
  for (const path of await files(join(options.root, "docs/evidence")))
    await cp(path, join(staging, "summaries", relative(join(options.root, "docs/evidence"), path)));
  const archive = join(options.output, `${name}.tar.gz`);
  const tar = Bun.spawnSync(["tar", "-czf", archive, "-C", options.output, name]);
  if (tar.exitCode !== 0) throw new Error(`tar failed: ${tar.stderr.toString()}`);
  await rm(staging, { recursive: true, force: true });
  const digest = createHash("sha256")
    .update(await readFile(archive))
    .digest("hex");
  await writeFile(`${archive}.sha256`, `${digest}  ${basename(archive)}\n`);
  return { archive, files: count };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  if (args[0] !== "bundle") throw new Error("Usage: release-evidence.ts bundle --reports <dir>");
  const values = (flag: string) =>
    args.flatMap((arg, index) => (arg === flag ? [args[index + 1]!] : []));
  const root = resolve(import.meta.dir, "..");
  const plan = JSON.parse(await readFile(join(root, ".changeset/release.json"), "utf8"));
  const [output] = values("--output");
  if (output === undefined) throw new Error("Pass --output <dir>");
  await mkdir(output, { recursive: true });
  const result = await bundleEvidence({
    root,
    version: plan.version,
    reports: values("--reports").map((path) => resolve(path)),
    output: resolve(output),
  });
  console.log(JSON.stringify({ protocol: "relkit.release-evidence", ...result }));
}

if (import.meta.main) await main();
