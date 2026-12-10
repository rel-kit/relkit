/**
 * Checks the built `.md` twin of a fixed sample of pages against the built HTML: the same headings
 * in the same order, the same number of code blocks, no leaked JSX and the docs index line. It reads
 * `dist`, so `bun run build` runs it after the build; without `dist` it is skipped with a note.
 */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { indexLine } from "../scripts/build-markdown.js";

const dist = resolve(import.meta.dir, "../dist");
const built = existsSync(resolve(dist, "docs.md"));
if (!built) console.warn("markdown-parity: skipped, dist is missing. Run `bun run build` first.");

/** One page per page type and per component in use. */
const sample = [
  "/docs", // index; DocsHero, HTML wrappers, Tooltip
  "/docs/learn", // index; CardGroup
  "/docs/learn/create-an-app", // quickstart; Steps, FileTree, Callout
  "/docs/learn/installation", // how-to; Tile in Columns, Icon
  "/docs/learn/save-orders", // tutorial
  "/docs/concepts/application", // concept
  "/docs/build/jobs", // overview; Steps from a shared setup include
  "/docs/build/services/define", // how-to; Accordion
  "/docs/build/database/define", // how-to; Tabs
  "/docs/build/buckets/define", // how-to; source include
  "/docs/integrations/redis", // overview; TypeTable
  "/docs/integrations/inngest", // overview; Frame
  "/guides/auth/email-password-sign-in", // guide how-to
  "/guides/upgrade/relkit-0-13", // upgrade; Diff
  "/docs/operate/troubleshooting", // troubleshooting
  "/docs/maturity", // reference; Badge
  "/docs/why-relkit", // project
  "/docs/api/jobs/definejob", // generated API reference
  "/docs/api/cli", // generated CLI reference; anchor targets
  "/docs/errors/relkit-add-cancelled", // generated error page
];

const entities: Record<string, string> = { amp: "&", gt: ">", lt: "<", quot: '"', "#39": "'" };
const normalize = (text: string) =>
  text
    .replace(/&(amp|gt|lt|quot|#39);/gu, (_, name: string) => entities[name] ?? "")
    .replace(/[‘’]/gu, "'")
    .replace(/[“”]/gu, '"')
    .replace(/\s+/gu, " ")
    .trim();

/** Headings and code blocks of the article, the page title included. */
function fromHtml(html: string) {
  const article = /<article[^>]*>([\s\S]*?)<\/article>/u.exec(html)?.[1] ?? "";
  const headings = [...article.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gu)].map(
    ([, level, text]) => `h${level} ${normalize((text ?? "").replace(/<[^>]+>/gu, ""))}`,
  );
  // A `Diff` renders one `<pre>` holding a `<code>` per side; its Markdown has a block per side.
  const codeBlocks = [...article.matchAll(/<pre([^>]*)>([\s\S]*?)<\/pre>/gu)].reduce(
    (sum, [, attributes, inner]) =>
      sum + (attributes?.includes("data-diff") ? (inner?.match(/<code /gu)?.length ?? 1) : 1),
    0,
  );
  return { codeBlocks, headings };
}

/** Headings and code blocks of the Markdown body, outside fenced code. */
function fromMarkdown(markdown: string) {
  const headings: string[] = [];
  let fence: string | undefined;
  let codeBlocks = 0;
  for (const line of markdown.split("\n")) {
    const marker = /^\s*(`{3,}|~{3,})/u.exec(line)?.[1];
    if (fence === undefined && marker) {
      fence = marker;
      codeBlocks += 1;
    } else if (fence && marker && marker[0] === fence[0] && marker.length >= fence.length) {
      fence = undefined;
    } else if (fence === undefined) {
      const heading = /^\s*(?:\d+\.\s+)?(#{1,6})\s+(.*?)\s*#*\s*$/u.exec(line);
      if (heading) {
        const text = (heading[2] ?? "")
          .replace(/\[([^\]]*)\]\([^)]*\)/gu, "$1")
          .replace(/[`*]/gu, "");
        headings.push(`h${heading[1]?.length} ${normalize(text)}`);
      }
    }
  }
  return { codeBlocks, headings };
}

describe.skipIf(!built)("built Markdown twins", () => {
  for (const route of sample) {
    test(route, () => {
      const html = readFileSync(resolve(dist, `.${route}/index.html`), "utf8");
      const markdown = readFileSync(resolve(dist, `.${route}.md`), "utf8");
      const body = markdown.replace(/^---\n[\s\S]*?\n---\n\n?/u, "");
      expect(body.split("\n")[0]).toBe(
        indexLine(process.env.RELKIT_DOCS_SITE ?? "https://relkit.dev"),
      );
      expect(body).not.toContain("<div");
      expect(body).not.toContain("className=");
      expect(body).not.toContain("{/*");
      const web = fromHtml(html);
      const agents = fromMarkdown(body);
      // The layout renders the front-matter title as the first `h1`; the twin keeps it in front matter.
      if (web.headings[0]?.startsWith("h1 ") && web.headings[0] !== agents.headings[0])
        web.headings.shift();
      expect(agents).toEqual(web);
      expect(html).toContain(`<link href="${route}.md" rel="alternate" type="text/markdown">`);
      // A `mode: frame` page, such as the docs index, has no outline and so no page actions.
      if (!/^mode: frame$/mu.test(markdown)) expect(html).toContain("Copy as Markdown");
    });
  }
});
