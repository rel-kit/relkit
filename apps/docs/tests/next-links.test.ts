/** Checks that every page outside the reference, the error codes and the blog leads somewhere. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import {
  countedPages,
  deadEnds,
  hasRelatedSection,
  readingOrder,
} from "../scripts/check-next-links.js";
import { documentationSidebar } from "../scripts/generate-navigation.js";
import { guideRelations } from "../scripts/guide-catalog.js";
import { renderRelated } from "../scripts/generate-guides.js";

const page = (frontmatter: string, body = "Body.") =>
  `---\ntitle: A page\n${frontmatter}---\n\n${body}\n`;

test("a page is a dead end only without both a next link and a Related section", () => {
  const order = ["/docs/a", "/docs/b", "/docs/last"];
  const pages = new Map([
    ["/docs/a", page("")],
    ["/docs/b", page("pagination: false\n")],
    ["/docs/last", page("")],
    ["/docs/unlisted", page("")],
    ["/docs/index-page", page("pagination: false\n", "## Related\n\n- [A](/docs/a)")],
    ["/docs/listed", page("pagination: false\nrelated:\n  - /docs/a\n")],
  ]);
  expect(deadEnds(pages, order)).toEqual(["/docs/b", "/docs/last", "/docs/unlisted"]);
});

test("the generated related links render as a visible Related list", () => {
  const relation = guideRelations.find(({ path }) => path === "docs/learn/next-steps")!;
  const related = renderRelated(relation);
  expect(related).toContain("## Related\n\n- [`relkit` API](/docs/api/app)");
  expect(related).not.toContain("Accordion");
  expect(hasRelatedSection(`<include>/_snippets/generated/related/x.mdx</include>`)).toBe(true);
});

test("the last tutorial chapter leads to What to build next", async () => {
  const order = readingOrder(documentationSidebar);
  expect(order[order.indexOf("/docs/learn/build-and-run") + 1]).toBe("/docs/learn/next-steps");
  const chapter = await Bun.file(
    resolve(import.meta.dir, "../content/docs/learn/build-and-run.mdx"),
  ).text();
  expect(chapter).toContain("[What to build next](/docs/learn/next-steps)");
});

test("no committed page is a dead end", async () => {
  const pages = await countedPages(resolve(import.meta.dir, ".."));
  expect(pages.size).toBeGreaterThan(160);
  expect(deadEnds(pages, readingOrder(documentationSidebar))).toEqual([]);
});
