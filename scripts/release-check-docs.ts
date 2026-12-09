/**
 * Bundles the version-matched docs into the `relkit` package at release time and checks the packed
 * copy: `docs/llms.txt` and the Quickstart are present, and every relative link resolves inside it.
 */
import { existsSync } from "node:fs";
import { join, posix } from "node:path";
import { bun, command, root } from "./release-check-support.js";

/** Archive members the packed `relkit` docs must contain. */
export const requiredDocs = ["package/docs/llms.txt", "package/docs/learn/create-an-app.md"];

const docsApp = join(root, "apps/docs");
const bundleTarget = join(root, "packages/relkit/docs");

/**
 * Builds the docs site when no build exists, then rewrites `packages/relkit/docs`: removes the
 * git-ignored output of the last run, leaving tracked files, and writes the bundle. The release
 * build (`bun run build`, or Turbo with `--ci-pack`) builds the docs site first.
 * @returns Completion after the bundle is written.
 */
export async function bundleRelkitDocs(): Promise<void> {
  if (!existsSync(join(docsApp, "dist/llms.txt")))
    await command(bun, ["run", "build"], docsApp, 3_600_000);
  await command("git", ["clean", "-fdX", "--", bundleTarget]);
  console.error(
    await command(
      bun,
      ["run", "scripts/build-package-docs.ts", "--out", bundleTarget],
      docsApp,
      600_000,
    ),
  );
}

/**
 * Checks that the packed listing holds the docs index and the Quickstart.
 * @param listing - Archive member names. @throws When a required member is missing.
 */
export function assertPackedDocs(listing: readonly string[]): void {
  const missing = requiredDocs.filter((path) => !listing.includes(path));
  if (missing.length > 0) throw new Error(`Packed relkit docs are missing: ${missing.join(", ")}`);
}

const linkPatterns = [
  /\]\(\s*<?([^)\s>]+)/gu,
  /^\s{0,3}\[[^\]]+\]:\s*<?([^\s>]+)/gmu,
  /\b(?:href|src)="([^"]+)"/gu,
];

/**
 * Lists the link targets of a Markdown file outside fenced code and inline code spans.
 * @param markdown - File content. @returns Targets as written.
 */
export function linkTargets(markdown: string): string[] {
  const targets: string[] = [];
  let fence: string | undefined;
  for (const line of markdown.split("\n")) {
    const marker = /^\s*(`{3,}|~{3,})/u.exec(line)?.[1];
    if (fence === undefined && marker !== undefined) fence = marker;
    else if (fence !== undefined) {
      if (marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length)
        fence = undefined;
    } else {
      const prose = line.replace(/`+[^`]*?`+/gu, "");
      for (const pattern of linkPatterns)
        for (const match of prose.matchAll(pattern)) targets.push(match[1]!);
    }
  }
  return targets;
}

/**
 * Finds relative links that do not resolve to a file of the tree.
 * @param files - Tree content by path relative to its root.
 * @returns One `file -> target` entry per broken link.
 */
export function unresolvedDocLinks(files: ReadonlyMap<string, string>): string[] {
  const broken: string[] = [];
  for (const [file, content] of files)
    for (const target of linkTargets(content)) {
      if (/^(?:[a-z][a-z\d+.-]*:|#|\/)/iu.test(target)) continue;
      const path = posix.normalize(posix.join(posix.dirname(file), target.split(/[?#]/u)[0]!));
      if (!files.has(path)) broken.push(`${file} -> ${target}`);
    }
  return broken;
}

/**
 * Checks the docs inside the packed `relkit` archive: required pages, no site-absolute or broken
 * relative links. @param artifacts - Packed archives by package name.
 * @param directory - Directory holding the archives. @returns Page and link counts.
 */
export async function assertPackedDocLinks(
  artifacts: readonly { name?: unknown; file?: unknown }[],
  directory: string,
): Promise<{ files: number; links: number }> {
  const artifact = artifacts.find((item) => item.name === "relkit");
  if (typeof artifact?.file !== "string") throw new Error("No packed relkit archive to check.");
  const archive = new Bun.Archive(await Bun.file(join(directory, artifact.file)).bytes());
  const entries = await archive.files("package/docs/**");
  assertPackedDocs([...entries.keys()]);
  const files = new Map<string, string>();
  for (const [path, file] of entries)
    files.set(path.slice("package/docs/".length), await file.text());
  const absolute = [...files].flatMap(([file, content]) =>
    linkTargets(content)
      .filter((target) => target.startsWith("/") && !target.startsWith("//"))
      .map((target) => `${file} -> ${target}`),
  );
  const broken = [...unresolvedDocLinks(files), ...absolute];
  if (broken.length > 0)
    throw new Error(`Packed relkit docs have broken links:\n${broken.slice(0, 50).join("\n")}`);
  const links = [...files.values()].reduce((sum, content) => sum + linkTargets(content).length, 0);
  console.error(`Packed relkit docs: ${files.size} files, ${links} links, none broken.`);
  return { files: files.size, links };
}
