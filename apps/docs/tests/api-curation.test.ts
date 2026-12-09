/** Protects the curated order of generated API pages: most-used APIs and examples first, then everything. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { leadWithCommonApis } from "../scripts/api-curation.js";
import { authoringNames } from "../scripts/api-related.js";
import { apiPackageDefinitions } from "../scripts/documentation-catalog.js";

const read = (slug: string) =>
  readFile(resolve(import.meta.dir, `../content/docs/api/${slug}.mdx`), "utf8");

test("moves a named entry and its example ahead of the file sections without duplicating it", () => {
  const source = [
    "## `a.ts`",
    "",
    "### helper",
    "",
    "Internal.",
    "",
    "### popular",
    "",
    "```ts",
    "### not a heading",
    "```",
    "",
    "#### Details",
    "",
    "## `b.ts`",
    "",
    "### other",
    "",
    "## `c.ts`",
    "",
    "### popular (type alias)",
  ].join("\n");
  const { lead, rest } = leadWithCommonApis(source, ["popular", "missing"]);
  expect(lead).toBe(
    ["### popular", "", "```ts", "### not a heading", "```", "", "#### Details"].join("\n"),
  );
  expect(rest).toContain("### helper");
  expect(rest).toContain("### other");
  expect(rest).toContain("### popular (type alias)");
  expect(rest.match(/^### popular$/gm)).toBeNull();
});

test("drops a file heading when its only entry moved", () => {
  const { rest } = leadWithCommonApis("## `a.ts`\n\n### only\n\n## `b.ts`\n\n### kept", ["only"]);
  expect(rest).not.toContain("`a.ts`");
  expect(rest).toContain("## `b.ts`");
});

/** Lists the names of an index table in row order. @param page - Index page source. @returns Names. */
function tableNames(page: string): string[] {
  return [...page.matchAll(/^\| (?:<a id="[^"]+"><\/a>)*\[([^\]]+)\]\(\/docs\/api\//gmu)].map(
    (match) => match[1]!,
  );
}

test("the jobs index leads with its most-used APIs, then lists the rest by name", async () => {
  const names = tableNames(await read("jobs"));
  expect(names.slice(0, 2)).toEqual(["defineTask", "defineJob"]);
  const rest = names.slice(authoringNames("jobs").length);
  expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
  expect(names).toContain("defineTaskEffect");
  expect(new Set(names).size).toBe(names.length);
});

test("every index with cataloged common APIs leads with them", async () => {
  for (const { slug } of apiPackageDefinitions) {
    const names = authoringNames(slug);
    if (names.length === 0) continue;
    const listed = tableNames(await read(slug));
    const curated = names.filter((name) => listed.includes(name));
    expect(listed.slice(0, curated.length), slug).toEqual(curated);
  }
});
