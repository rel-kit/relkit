/** Checks that no two routed pages share a title, so a search result or browser tab names one page. */
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { frontmatterValue } from "../lib/page-types.js";
import { contentFiles } from "../scripts/generation-files.js";

/**
 * Lists titles that more than one page uses.
 * @param titles - Title by page path.
 * @returns One message per shared title, naming its pages.
 */
function duplicateTitles(titles: ReadonlyMap<string, string>): string[] {
  const pages = new Map<string, string[]>();
  for (const [path, title] of titles) pages.set(title, [...(pages.get(title) ?? []), path]);
  return [...pages]
    .filter(([, paths]) => paths.length > 1)
    .map(([title, paths]) => `"${title}": ${paths.join(", ")}`);
}

test("a shared title is reported with its pages", () => {
  const titles = new Map([
    ["docs/a.mdx", "Testing"],
    ["docs/b.mdx", "Testing"],
    ["docs/c.mdx", "Test jobs"],
  ]);
  expect(duplicateTitles(titles)).toEqual(['"Testing": docs/a.mdx, docs/b.mdx']);
});

test("routed pages outside the error codes have unique titles", async () => {
  const content = resolve(import.meta.dir, "../content");
  const titles = new Map<string, string>();
  for (const file of await contentFiles(content)) {
    const path = relative(content, file).split(sep).join("/");
    if (!/\.mdx?$/u.test(path) || path.split("/").some((part) => part.startsWith("_"))) continue;
    if (path.startsWith("docs/errors/")) continue;
    const title = frontmatterValue(readFileSync(file, "utf8"), "title");
    expect(title, path).toBeDefined();
    titles.set(path, title!);
  }
  expect(titles.size).toBeGreaterThan(200);
  expect(duplicateTitles(titles)).toEqual([]);
});
