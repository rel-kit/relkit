/**
 * Fails when a current-status surface still says RelKit is pre-1.0, that a rule lasts until 1.0,
 * or that Core follows semantic versioning, which 1.x does not promise, while the release group is
 * at 1.0 or later. Historical pages (the changelog, the 0.x upgrade guides and `CHANGELOG.md`) keep
 * their old wording and are not read. `bun run check` runs it with the version of the `relkit`
 * package.
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { releaseVersion } from "./breaking-migrations.ts";

/** Files and folders that describe RelKit as it is today, relative to the repository root. */
export const STATUS_SURFACES = [
  "README.md",
  "CONTRIBUTING.md",
  ".github/pull_request_template.md",
  "packages",
  "integrations/packages",
  "templates/default/v1",
  "apps/docs/components",
  "apps/docs/pages",
  "apps/docs/content",
  ".agents/skills/relkit",
  ".agents/skills/relkit-docs",
] as const;

/** Paths under the surfaces that record the past; their wording stays as released. */
const historical = [
  /^apps\/docs\/content\/docs\/changelog\//u,
  /^apps\/docs\/content\/guides\/upgrade\/relkit-0-/u,
  /(?:^|\/)CHANGELOG\.md$/u,
];

/** Sentences a 1.0 release must not say about itself, with the reason printed on a match. */
const stale: readonly { readonly pattern: RegExp; readonly says: string }[] = [
  { pattern: /\bpre-?1\.0\b/giu, says: "calls RelKit pre-1.0" },
  { pattern: /\bnot yet (?:at )?1\.0\b/giu, says: "says RelKit is not yet 1.0" },
  {
    pattern: /\buntil\s+(?:Core\s+|RelKit\s+)?(?:reaches\s+|is\s+at\s+)?1\.0\b/giu,
    says: "says a rule lasts until 1.0",
  },
  {
    pattern: /\bCore\s+follows\s+semantic\s+versioning\b/giu,
    says: "says Core follows semantic versioning",
  },
  { pattern: /\bRelKit\s+is\s+experimental\b/giu, says: "calls RelKit experimental" },
];

const readable = /\.(?:md|mdx|astro|tsx)$/u;
const skipped = new Set(["node_modules", "dist", ".astro", ".relkit", "generated-api"]);

/**
 * Lists every stale status sentence on the current-status surfaces.
 * @param root - Repository root. @param version - Version of the release group.
 * @returns One `path:line: reason` line per match; empty below 1.0 or when every surface is current.
 */
export async function versionStatusProblems(root: string, version: string): Promise<string[]> {
  if (Number(version.split(".")[0]) < 1) return [];
  const problems: string[] = [];
  for (const surface of STATUS_SURFACES) {
    for (const file of await surfaceFiles(join(root, surface))) {
      const path = relative(root, file).split("\\").join("/");
      if (historical.some((pattern) => pattern.test(path))) continue;
      const text = await readFile(file, "utf8");
      for (const { pattern, says } of stale)
        for (const match of text.matchAll(pattern))
          problems.push(`${path}:${lineOf(text, match.index)}: ${says} ("${match[0]}")`);
    }
  }
  return problems.sort();
}

async function surfaceFiles(path: string): Promise<string[]> {
  const entries = await readdir(path, { withFileTypes: true }).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOTDIR") return path;
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  });
  if (typeof entries === "string") return readable.test(path) ? [path] : [];
  const files: string[] = [];
  for (const entry of entries) {
    if (skipped.has(entry.name)) continue;
    const child = join(path, entry.name);
    if (entry.isDirectory()) files.push(...(await surfaceFiles(child)));
    else if (readable.test(entry.name)) files.push(child);
  }
  return files;
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split("\n").length;
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, "..");
  const version = await releaseVersion();
  const problems = await versionStatusProblems(root, version);
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(
      `RelKit is at ${version}, but ${problems.length} current-status sentence(s) say otherwise. ` +
        "Core changes incompatibly only in a minor or major release, and Labs in any; see " +
        "apps/docs/content/docs/versioning.mdx.",
    );
    process.exitCode = 1;
  } else console.log(`Version status check passed: no surface contradicts RelKit ${version}.`);
}
