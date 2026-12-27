/**
 * Release check for breaking changesets. A changeset is breaking when versioning would group it
 * under Breaking (`classifyChange`). From 1.0, it is a minor or major change, never a patch, and
 * its summary must link a section of an upgrade guide under `/guides/upgrade/` that exists. The
 * section's anchor must be the `guide` anchor of a `relkit migrate` rule, which is how a breaking
 * change names the rule that migrates it; a change with the sentence `No code changes` needs no
 * rule. From 2.0, it is a major change. Before 1.0, it needs no rule or guide: its summary must
 * show the old and the new form, as `Before:` and `After:` each followed by a code span.
 * `bun run check` runs it on `.changeset` with the version of the `relkit` package.
 */
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { classifyChange } from "./version-packages.ts";

const root = resolve(import.meta.dirname, "..");
const noCode = /(?:^|[.:]\s+)No code changes\b/m;
const beforeAfter = /\bBefore:\s*`[^`]+`[\s\S]*?\bAfter:\s*`[^`]+`/;
const link = /\]\((?:https:\/\/relkit\.dev)?(\/guides\/upgrade\/[a-z0-9-]+)#([a-z0-9-]+)\)/g;

/** Where the check reads changesets, guide pages and rule anchors. */
export interface BreakingMigrationSources {
  readonly changesets: string;
  readonly guides: string;
  readonly ruleAnchors: ReadonlySet<string>;
  /** The current version of the release group; below 1.0 the changelog rule applies. */
  readonly version: string;
}

/**
 * Lists every breaking changeset that lacks what its release needs: before 1.0 a changelog entry
 * that shows the old and the new form, from 1.0 an upgrade guide section, a minor or major release,
 * and a migration rule when there is code to rewrite.
 * @param sources - Changeset folder, docs content folder, the rules' guide anchors and the version.
 * @returns One problem line per failing changeset; empty when the release can version.
 */
export async function breakingMigrationProblems(sources: BreakingMigrationSources) {
  const problems: string[] = [];
  const major = Number(sources.version.split(".")[0]);
  const beforeOneZero = major < 1;
  const names = (await readdir(sources.changesets)).filter(
    (name) => name.endsWith(".md") && name !== "README.md",
  );
  for (const name of names.sort()) {
    const text = await readFile(join(sources.changesets, name), "utf8");
    const parts = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
    if (parts === null) continue;
    const releases = [
      ...parts[1]!.matchAll(/^\s*"?([^":]+)"?\s*:\s*(major|minor|patch)\s*$/gm),
    ].map(([, release, type]) => ({ name: release!, type: type! }));
    let kind: string;
    try {
      kind = classifyChange({ summary: parts[2]!, releases }).kind;
    } catch {
      problems.push(
        beforeOneZero
          ? `${name}: breaking change does not show the new form (Before: \`old\` After: \`new\`).`
          : `${name}: breaking change has no migration guide link.`,
      );
      continue;
    }
    if (kind !== "Breaking") continue;
    if (beforeOneZero) {
      if (!beforeAfter.test(parts[2]!))
        problems.push(
          `${name}: breaking change does not show the new form (Before: \`old\` After: \`new\`).`,
        );
      continue;
    }
    if (major >= 2 && !releases.some(({ type }) => type === "major"))
      problems.push(`${name}: from 2.0, a breaking change needs a major release.`);
    else if (releases.every(({ type }) => type === "patch"))
      problems.push(`${name}: a breaking change needs a minor or major release, not a patch.`);
    const needsRule = !noCode.test(parts[2]!);
    const sections = [...parts[2]!.matchAll(link)];
    if (sections.length === 0) {
      problems.push(
        `${name}: link the migration guide section of this change (/guides/upgrade/<page>#<section>).`,
      );
      continue;
    }
    for (const [, page, anchor] of sections) {
      if (needsRule && !sources.ruleAnchors.has(anchor!))
        problems.push(
          `${name}: #${anchor} is not the guide section of any relkit migrate rule. Add the rule, or say \`No code changes\` when applications have nothing to rewrite.`,
        );
      const guide = await readFile(join(sources.guides, `${page}.mdx`), "utf8").catch(() => "");
      if (!guide.includes(`[#${anchor}]`))
        problems.push(`${name}: ${page}#${anchor} is not a section of the migration guide.`);
    }
  }
  return problems;
}

/**
 * Reads the `relkit migrate` rules' guide anchors from the CLI source. The path is computed, like
 * `performance.ts` loads package sources, because the workspace root does not depend on the CLI.
 * @returns Every rule's guide anchor.
 */
export async function ruleAnchors(): Promise<Set<string>> {
  const module = (await import(join(root, "packages/cli/src/migration/code-rules/index.ts"))) as {
    readonly codeRules: readonly { readonly guide: string }[];
  };
  return new Set(module.codeRules.map((rule) => rule.guide));
}

/**
 * Reads the version of the fixed release group from the `relkit` package.
 * @returns The current version, such as `0.12.2`.
 */
export async function releaseVersion(): Promise<string> {
  const manifest = JSON.parse(
    await readFile(join(root, "packages/relkit/package.json"), "utf8"),
  ) as { readonly version: string };
  return manifest.version;
}

/**
 * Checks the repository's pending changesets against the real rules and guide.
 * @returns Nothing; sets a failing exit code and prints each problem.
 */
async function main(): Promise<void> {
  const problems = await breakingMigrationProblems({
    changesets: join(root, ".changeset"),
    guides: join(root, "apps/docs/content"),
    ruleAnchors: await ruleAnchors(),
    version: await releaseVersion(),
  });
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) {
    console.error(`Breaking migration check failed with ${problems.length} problem(s).`);
    process.exitCode = 1;
  } else
    console.log(
      "Breaking migration check passed: every breaking change shows what its release needs.",
    );
}

if (import.meta.main) await main();
