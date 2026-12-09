import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { frontmatterValue, pageTypeProblem, pageTypes } from "../lib/page-types.js";
import { pageTypeProblems } from "../scripts/check-page-types.js";

const page = (type?: string) =>
  `---\ntitle: Define a cache\n${type === undefined ? "" : `type: ${type}\n`}sidebar:\n  icon: database\n---\n\nBody.\n`;

test("every allowed page type passes", () => {
  for (const type of pageTypes)
    expect(pageTypeProblem("docs/build/cache.mdx", page(type))).toBeUndefined();
});

test("a page without a type is reported, except in the blog", () => {
  expect(pageTypeProblem("docs/build/cache.mdx", page())).toContain(
    "docs/build/cache.mdx: type is missing",
  );
  expect(pageTypeProblem("guides/cache.mdx", page())).toContain("type is missing");
  expect(pageTypeProblem("blog/post.mdx", page())).toBeUndefined();
});

test("an unknown page type is reported with the page and the allowed values", () => {
  const problem = pageTypeProblem("docs/build/cache.mdx", page("banana"));
  expect(problem).toContain('docs/build/cache.mdx: type "banana"');
  expect(problem).toContain("how-to");
});

test("the blog content type is allowed only in the blog folder", () => {
  expect(pageTypeProblem("blog/post.mdx", page("blog"))).toBeUndefined();
  expect(pageTypeProblem("docs/post.mdx", page("blog"))).toContain('type "blog"');
});

test("frontmatter values are read from the top level only, without quotes or comments", () => {
  const source = `---\ntitle: "Quoted: title"\ntype: how-to # required\nsidebar:\n  type: nested\n---\n\ntype: body\n`;
  expect(frontmatterValue(source, "title")).toBe("Quoted: title");
  expect(frontmatterValue(source, "type")).toBe("how-to");
  expect(frontmatterValue("No frontmatter\ntype: tutorial\n", "type")).toBeUndefined();
});

test("every committed page outside the blog declares an allowed type", async () => {
  const content = resolve(import.meta.dir, "../content");
  expect(await pageTypeProblems(content)).toEqual([]);
  const read = async (path: string) =>
    frontmatterValue(await Bun.file(resolve(content, path)).text(), "type");
  expect(await read("docs/api/cli.mdx")).toBe("index");
  expect(await read("docs/api/cli/doctor.mdx")).toBe("reference");
  expect(await read("docs/api/jobs.mdx")).toBe("index");
  expect(await read("docs/api/jobs/definejob.mdx")).toBe("reference");
  expect(await read("docs/api/inspector-protocol.mdx")).toBe("reference");
  expect(await read("docs/api/public.mdx")).toBe("index");
  expect(await read("docs/errors/index.mdx")).toBe("index");
  expect(await read("docs/errors/relkit-db-schema-drift.mdx")).toBe("reference");
});
