/**
 * Fails on a fenced `ts` or `tsx` block in authored MDX that is not marked `illustrative`.
 * Code that a reader may copy comes from an `<include source=...>` of a tested example; a block
 * that cannot compile alone (a fragment, a signature, a before and after) carries
 * `illustrative="true"` after its language: ```` ```ts illustrative="true" ````.
 * `--count` prints the totals per section and does not fail.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { typescriptFences, unverifiedCode } from "../lib/inline-code.js";
import { inlineCodePages } from "./inline-code-pages.js";

/** Counts of fenced TypeScript blocks in one section. */
export interface InlineCodeCount {
  readonly unmarked: number;
  readonly illustrative: number;
}

/**
 * Lists every unmarked fenced TypeScript block.
 * @param app - Docs app directory.
 * @returns One line per block as `path:line`.
 */
export async function inlineCodeProblems(app: string): Promise<string[]> {
  const problems: string[] = [];
  for (const path of await inlineCodePages(app))
    for (const block of unverifiedCode(readFileSync(resolve(app, path), "utf8")))
      problems.push(
        `${path}:${block.line} fenced ${block.lang} block is not an include of a tested example; add one or mark the fence \`${block.lang} illustrative="true"\`.`,
      );
  return problems;
}

/**
 * Counts the fenced TypeScript blocks per section (the two path parts after `content`).
 * @param app - Docs app directory.
 * @returns Counts by section.
 */
export async function inlineCodeCounts(app: string): Promise<Map<string, InlineCodeCount>> {
  const sections = new Map<string, InlineCodeCount>();
  for (const path of await inlineCodePages(app)) {
    const blocks = typescriptFences(readFileSync(resolve(app, path), "utf8"));
    if (blocks.length === 0) continue;
    const parts = path.split("/").slice(1);
    const section = parts.length > 2 ? parts.slice(0, 2).join("/") : parts[0]!;
    const before = sections.get(section) ?? { unmarked: 0, illustrative: 0 };
    const illustrative = blocks.filter((block) => block.illustrative).length;
    sections.set(section, {
      unmarked: before.unmarked + blocks.length - illustrative,
      illustrative: before.illustrative + illustrative,
    });
  }
  return sections;
}

if (import.meta.main) {
  const app = resolve(import.meta.dir, "..");
  if (process.argv.includes("--count")) {
    let unmarked = 0;
    let illustrative = 0;
    for (const [section, count] of [...(await inlineCodeCounts(app))].sort(([a], [b]) =>
      a.localeCompare(b),
    )) {
      console.log(`${section}: unmarked ${count.unmarked}, illustrative ${count.illustrative}`);
      unmarked += count.unmarked;
      illustrative += count.illustrative;
    }
    console.log(`Total: unmarked ${unmarked}, illustrative ${illustrative}.`);
  } else {
    const problems = await inlineCodeProblems(app);
    if (problems.length > 0) {
      console.error(`Unverified inline code:\n${problems.join("\n")}`);
      process.exit(1);
    }
    console.log("Inline code: every fenced ts and tsx block is marked illustrative.");
  }
}
