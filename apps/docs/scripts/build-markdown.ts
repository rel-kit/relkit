/**
 * Cleans each page's built `.md` twin; run after `blume build` and `scripts/build-llms.ts`.
 * Blume keeps MDX comments and the `[#anchor]` heading suffix in the twin, and has no hook for a
 * line before the body, so this step removes both and adds one line naming the docs index.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { scanProject } from "blume/core/project-graph.ts";

const root = resolve(import.meta.dir, "..");
const frontmatter = /^---\n[\s\S]*?\n---\n/u;
const anchorSuffix = /^(\s*(?:\d+\.\s+)?#{1,6}\s.*?)\s+\[#[\w-]+\]\s*$/u;

/** The line that starts every twin's body: navigation only, as `WRITING.md` allows.
 * @param site - Site URL without a trailing slash. @returns The line. */
export const indexLine = (site: string): string => `Documentation index: ${site}/llms.txt`;

/** Splits Markdown into prose and fenced-code segments, fences kept whole.
 * @param markdown - Markdown text. @returns Segments in order. */
export function segments(markdown: string): { code: boolean; lines: string[] }[] {
  const out: { code: boolean; lines: string[] }[] = [];
  let fence: string | undefined;
  for (const line of markdown.split("\n")) {
    const marker = /^\s*(`{3,}|~{3,})/u.exec(line)?.[1];
    const opens = fence === undefined && marker !== undefined;
    const closes =
      fence !== undefined &&
      marker !== undefined &&
      marker[0] === fence[0] &&
      marker.length >= fence.length;
    const code = fence !== undefined || opens;
    const last = out.at(-1);
    if (last && last.code === code && !opens) last.lines.push(line);
    else out.push({ code, lines: [line] });
    if (opens) fence = marker;
    else if (closes) fence = undefined;
  }
  return out;
}

/** Removes MDX comments and `[#anchor]` heading suffixes outside fenced code, and the
 * `illustrative="true"` check marker from fence openings.
 * @param markdown - A built `.md` twin. @returns The cleaned text. */
export function cleanMarkdownMirror(markdown: string): string {
  const parts = segments(markdown).map(({ code, lines }) => {
    if (code) {
      const [opening = "", ...body] = lines;
      return [opening.replace(/\s+illustrative="true"/u, ""), ...body].join("\n");
    }
    return lines
      .map((line) => line.replace(anchorSuffix, "$1"))
      .join("\n")
      .replace(/^[ \t]*\{\/\*[\s\S]*?\*\/\}[ \t]*$/gmu, "");
  });
  return parts.join("\n").replace(/\n{3,}/gu, "\n\n");
}

/** Cleans a twin and puts the index line first in its body, after any front matter.
 * @param markdown - A built `.md` twin. @param site - Site URL. @returns The final twin. */
export function finishMarkdownMirror(markdown: string, site: string): string {
  const clean = cleanMarkdownMirror(markdown);
  const head = frontmatter.exec(clean)?.[0] ?? "";
  const line = indexLine(site);
  const rest = clean.slice(head.length).replace(/^\n+/u, "");
  const body = rest.startsWith(`${line}\n`) ? rest.slice(line.length).replace(/^\n+/u, "") : rest;
  return `${head}${head ? "\n" : ""}${line}\n\n${body}`;
}

if (import.meta.main) {
  const dist = resolve(root, "dist");
  if (!existsSync(dist)) throw new Error("Run `blume build` first: dist is missing.");
  const project = await scanProject(root, { mode: "build" });
  const site = (project.config.deployment.options.site ?? "").replace(/\/$/u, "");
  let count = 0;
  for (const page of project.graph.pages) {
    // `/index.md` is Blume's copy of the docs index itself.
    if (page.route === "/") continue;
    const file = resolve(dist, `.${page.route}.md`);
    if (!existsSync(file)) continue;
    writeFileSync(file, finishMarkdownMirror(readFileSync(file, "utf8"), site));
    count += 1;
  }
  console.log(`Cleaned ${count} Markdown twins.`);
}
