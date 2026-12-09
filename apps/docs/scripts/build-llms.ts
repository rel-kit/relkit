/** Replaces the built `llms.txt` and `llms-full.txt` with curated files; run after `blume build`. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { metaDescription } from "blume/core/manifest.ts";
import { scanProject } from "blume/core/project-graph.ts";
import type { NavNode, PageRecord } from "blume/core/types.ts";
import { apiIndexRoute, renderApiIndex } from "./build-llms-api.js";

const root = resolve(import.meta.dir, "..");

/** Sections listed in `llms.txt`, in navigation order: a sidebar group by the route of its overview, or by its label when it has none. */
const indexSections = ["Get started", "/docs/learn/concepts", "/docs/build", "/guides"];
/** Sections whose full pages make up `llms-full.txt`. */
const bundleSections = ["Get started", "/docs/learn/concepts", "/guides"];
const referenceSection = "/docs/api";
const errorsRoute = "/docs/errors";

const summary =
  "RelKit is a TypeScript backend framework for Bun and Node. You declare functions, HTTP routes, " +
  "events, jobs, database access, auth, storage and agents in plain TypeScript files, and RelKit " +
  "validates them as one application graph, serves them, and generates the OpenAPI document and a " +
  "typed client. Each link below returns one page as Markdown.";

const currentAndRemoved = [
  "Current and removed:",
  "",
  "- Import from the `relkit` package and its subpaths, such as `relkit/jobs`, not from `@relkit/app`.",
  "- `relkit deploy` is removed. Build a container image with `relkit docker` instead.",
].join("\n");

/** What the curated files are built from: the sidebar tree, the indexable pages and the site URL. */
export interface LlmsSource {
  readonly description: string;
  readonly pages: ReadonlyMap<string, PageRecord>;
  readonly sidebar: readonly NavNode[];
  readonly site: string;
  readonly title: string;
}

/** Reads the sidebar and page metadata through Blume's project scan.
 * @returns The inputs of both curated files. */
export async function readLlmsSource(): Promise<LlmsSource> {
  const project = await scanProject(root, { mode: "build" });
  const pages = project.graph.pages.filter((page) => !page.meta.draft && !page.meta.ai.exclude);
  return {
    description: project.config.description ?? "",
    pages: new Map(pages.map((page) => [page.route, page])),
    sidebar: project.graph.navigation.sidebar,
    site: (project.config.deployment.options.site ?? "").replace(/\/$/u, ""),
    title: project.config.title,
  };
}

/** Finds a top-level sidebar group by the route of its overview page, or by its label.
 * @param source - Sidebar and pages. @param route - Overview route or label. @returns The group. */
function section(source: LlmsSource, route: string): Extract<NavNode, { kind: "group" }> {
  const group = source.sidebar.find(
    (node) => node.kind === "group" && (node.route === route || node.label === route),
  );
  if (!group || group.kind !== "group") throw new Error(`Sidebar has no section at ${route}`);
  return group;
}

/** Lists a group's pages in navigation order, overview first.
 * @param source - Sidebar and pages. @param node - Group or page. @returns Its page records. */
function pagesOf(source: LlmsSource, node: NavNode): PageRecord[] {
  const own = node.route ? source.pages.get(node.route) : undefined;
  const children = node.kind === "group" ? node.children.flatMap((c) => pagesOf(source, c)) : [];
  return [...(own ? [own] : []), ...children];
}

/** Builds `/docs/api/llms.txt` from every page under the reference route.
 * @param source - Sidebar and pages. @returns The file content. */
export function renderApiLlms(source: LlmsSource): string {
  const order = pagesOf(source, section(source, referenceSection)).map((page) => page.route);
  return renderApiIndex(source, order);
}

const markdownUrl = (source: LlmsSource, route: string) => `${source.site}${route}.md`;

/** Renders one page as an `llms.txt` list line that links its Markdown form.
 * @param source - Site URL. @param page - Page record. @returns The line. */
function line(source: LlmsSource, page: PageRecord): string {
  const description = metaDescription(page);
  const title = page.title.replace(/[[\]]/gu, "");
  return `- [${title}](${markdownUrl(source, page.route)})${description ? `: ${description}` : ""}`;
}

/** Renders a sidebar group as a heading, its pages, then its nested groups.
 * @param source - Sidebar and pages. @param group - Group to render.
 * @param depth - Heading level. @returns Markdown blocks. */
function renderGroup(source: LlmsSource, group: NavNode, depth: number): string[] {
  if (group.kind !== "group") return [];
  const overview = group.route ? source.pages.get(group.route) : undefined;
  const loose = group.children.flatMap((node) => {
    const page = node.kind === "page" ? source.pages.get(node.route) : undefined;
    return page ? [page] : [];
  });
  const lines = [...(overview ? [overview] : []), ...loose].map((page) => line(source, page));
  const nested = group.children.flatMap((node) => renderGroup(source, node, depth + 1));
  if (lines.length === 0 && nested.length === 0) return [];
  const heading = `${"#".repeat(Math.min(depth, 6))} ${group.label}`;
  return [heading, ...(lines.length > 0 ? [lines.join("\n")] : []), ...nested];
}

/** Builds `llms.txt`: summary, current facts, then one Markdown link per page.
 * @param source - Sidebar and pages. @returns The file content. */
export function renderLlmsIndex(source: LlmsSource): string {
  const errors = source.pages.get(errorsRoute);
  if (!errors) throw new Error(`Missing page ${errorsRoute}`);
  const blocks = [
    `# ${source.title}`,
    `> ${source.description}`,
    summary,
    currentAndRemoved,
    ...indexSections.flatMap((route) => renderGroup(source, section(source, route), 2)),
    "## Error codes",
    `${line(source, errors)} Each \`RELKIT_*\` code has its own page: lowercase the code and replace ` +
      `underscores with hyphens, as in \`${source.site}${errorsRoute}/relkit-schema-unavailable.md\`.`,
    "## Reference",
    `- [API reference index](${source.site}${apiIndexRoute}.txt): every reference page with its summary, nested by subpath. It covers the public API of each \`relkit\` subpath and integration, one page per export, the CLI commands, the configuration file and the Inspector protocol.`,
  ];
  return `${blocks.join("\n\n")}\n`;
}

/** Drops MDX comment lines, such as the generator's marker, outside fenced code.
 * @param markdown - A page's Markdown mirror. @returns The text without those lines. */
function withoutComments(markdown: string): string {
  let fenced = false;
  const kept = markdown.split("\n").filter((text) => {
    if (/^\s*(?:```|~~~)/u.test(text)) fenced = !fenced;
    return fenced || !/^\s*\{\/\*.*\*\/\}\s*$/u.test(text);
  });
  return kept.join("\n").replace(/\n{3,}/gu, "\n\n");
}

/** Builds `llms-full.txt` from the built Markdown mirrors of Learn, Concepts and Guides.
 * @param source - Sidebar and pages. @param readMirror - Reads a route's built `.md` mirror.
 * @returns The file content, in navigation order. */
export function renderLlmsBundle(
  source: LlmsSource,
  readMirror: (route: string) => string,
): string {
  const pages = bundleSections.flatMap((route) => pagesOf(source, section(source, route)));
  const sections = pages.map((page) => {
    const body = withoutComments(readMirror(page.route).replace(/^---\n[\s\S]*?\n---\n/u, ""));
    return [`# ${page.title}`, `Source: ${markdownUrl(source, page.route)}`, "", body.trim()].join(
      "\n",
    );
  });
  const header = `# ${source.title}\n\n> ${source.description}\n\nThe tutorial, core concepts and guides of the ${source.title} documentation, in navigation order. Modules and the API reference are linked from ${source.site}/llms.txt.`;
  return `${[header, ...sections].join("\n\n---\n\n")}\n`;
}

if (import.meta.main) {
  const dist = resolve(root, "dist");
  if (!existsSync(dist)) throw new Error("Run `blume build` first: dist is missing.");
  const source = await readLlmsSource();
  const index = renderLlmsIndex(source);
  const bundle = renderLlmsBundle(source, (route) =>
    readFileSync(resolve(dist, `.${route}.md`), "utf8"),
  );
  const api = renderApiLlms(source);
  mkdirSync(resolve(dist, "docs/api"), { recursive: true });
  writeFileSync(resolve(dist, "docs/api/llms.txt"), api);
  writeFileSync(resolve(dist, "llms.txt"), index);
  writeFileSync(resolve(dist, "llms-full.txt"), bundle);
  console.log(
    `Wrote llms.txt (${index.length} characters), docs/api/llms.txt (${api.length} characters) and llms-full.txt (${bundle.length} characters).`,
  );
}
