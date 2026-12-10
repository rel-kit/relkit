/**
 * The release gate of a major version (D10 of `openspec/changes/archive/2026-12-10-release-1-0/design.md`). The
 * version pull request publishes by itself once a major changeset reaches `main`, so the gate is
 * checked on a candidate commit before it, and its record is committed after it: the candidate,
 * the links of the gate's runs, the measurement report and a hash of the source files of every
 * published package. `bun run check` runs this script. While a pending changeset bumps a package
 * of the fixed group by a major, it fails unless the record exists and its hash equals the hash of
 * the same files now, so package code cannot change after the gate passed. With no major
 * changeset it passes. `--hash` prints the hash to write into the record.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** Where the record lives, relative to the repository root. */
export const GATE_RECORD = ".changeset/release-gate.json";

/** Folders whose files are tests, never published source. */
const TEST_FOLDER = /(?:^|\/)(?:tests?|e2e|__tests__)\//;

/** Sources outside a package folder that a published package ships: the templates and the UI. */
const SHARED_SOURCES = ["templates", "apps/inspector"];

/** What the record holds; `sourceHash` is what the check compares. */
export interface GateRecord {
  readonly version: string;
  readonly candidate: string;
  readonly runs: Readonly<Record<string, string>>;
  readonly measurement: string;
  readonly sourceHash: string;
}

/** Lists the pending changesets that bump a package by a major. */
export function majorChangesets(root: string): string[] {
  const folder = join(root, ".changeset");
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith(".md") && name !== "README.md")
    .filter((name) => {
      const header = /^---\n([\s\S]*?)\n---/.exec(readFileSync(join(folder, name), "utf8"));
      return header !== null && /:\s*major\s*$/m.test(header[1]!);
    })
    .sort();
}

/** Lists the folders of the published packages: every workspace package that is not private. */
export function publishedPackages(root: string): string[] {
  return ["packages", "integrations/packages"].flatMap((parent) => {
    const folder = join(root, parent);
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .map((name) => join(parent, name))
      .filter((path) => {
        const manifest = join(root, path, "package.json");
        if (!existsSync(manifest)) return false;
        return (
          (JSON.parse(readFileSync(manifest, "utf8")) as { private?: boolean }).private !== true
        );
      })
      .sort();
  });
}

/** Lists the files Git tracks under `paths`, without tests, so local files never count. */
function trackedFiles(root: string, paths: readonly string[]): string[] {
  const listed = execFileSync("git", ["ls-files", "-z", "--", ...paths], { cwd: root })
    .toString("utf8")
    .split("\0");
  return listed
    .filter((path) => path !== "" && !TEST_FOLDER.test(path) && !/\.test\.[cm]?[jt]sx?$/.test(path))
    .filter((path) => existsSync(join(root, path)))
    .sort();
}

/**
 * Hashes the source files of every published package: the files Git tracks in each package's
 * folder (its `src`, its manifest and anything else it holds) and in the shared sources a package
 * ships, without tests. The hash covers each file's path and bytes, in path order.
 * @param root - Repository root.
 * @returns The hash as `sha256:<hex>`.
 */
export function sourceHash(root: string): string {
  const paths = trackedFiles(root, [...publishedPackages(root), ...SHARED_SOURCES]);
  const hash = createHash("sha256");
  for (const path of paths) {
    hash.update(`${path}\0`);
    hash.update(readFileSync(join(root, path)));
    hash.update("\0");
  }
  return `sha256:${hash.digest("hex")}`;
}

/**
 * Checks the gate of a pending major release.
 * @param root - Repository root.
 * @returns One problem per failure; empty when no major changeset is pending or the record holds.
 */
export function releaseGateProblems(root: string): string[] {
  const majors = majorChangesets(root);
  if (majors.length === 0) return [];
  const path = join(root, GATE_RECORD);
  const named = majors.join(", ");
  if (!existsSync(path))
    return [
      `${named} bumps the fixed group by a major, and ${GATE_RECORD} does not exist. Run the release gate on the candidate and commit its record (design D10).`,
    ];
  const record = JSON.parse(readFileSync(path, "utf8")) as Partial<GateRecord>;
  const problems: string[] = [];
  for (const field of ["version", "candidate", "measurement", "sourceHash"] as const)
    if (typeof record[field] !== "string" || record[field] === "")
      problems.push(`${GATE_RECORD} has no ${field}.`);
  if (record.runs === undefined || Object.keys(record.runs).length === 0)
    problems.push(`${GATE_RECORD} has no runs.`);
  const now = sourceHash(root);
  if (record.sourceHash !== undefined && record.sourceHash !== now)
    problems.push(
      `${GATE_RECORD} was written for other package sources (${record.sourceHash}, now ${now}): package code changed after the gate passed. Run the gate again on the new candidate.`,
    );
  return problems;
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, "..");
  if (process.argv.includes("--hash")) console.log(sourceHash(root));
  else {
    const problems = releaseGateProblems(root);
    for (const problem of problems) console.error(problem);
    if (problems.length > 0) {
      console.error(`Release gate check failed with ${problems.length} problem(s).`);
      process.exitCode = 1;
    } else console.log("Release gate check passed: no major release is pending without its gate.");
  }
}
