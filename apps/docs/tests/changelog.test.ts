/** Checks the generated changelog pages: coverage of every release, page size and MDX escaping. */
import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import {
  changelogPages,
  changelogReleases,
  changelogSlugs,
  escapeMdx,
  renderChangelog,
} from "../scripts/generate-changelog.js";

const root = resolve(import.meta.dir, "../../..");
const directory = resolve(import.meta.dir, "../content/docs/changelog");
const source = readFileSync(resolve(root, "CHANGELOG.md"), "utf8");

const sample = [
  "# Changelog",
  "",
  "## Unreleased",
  "",
  "- Not released yet.",
  "",
  "## 1.1.1",
  "",
  "### Fixed",
  "",
  "- One fix.",
  "",
  "## 1.1.0",
  "",
  "### New",
  "",
  "- First feature with `<T>` and {braces}.",
  "- Second feature.",
  "",
  "## 1.0.0",
  "",
  "### New",
  "",
  "- The first release.",
  "",
].join("\n");

test("a minor version is one page, newest first, without the unreleased section", () => {
  const pages = changelogPages(sample);
  expect(pages.map(({ slug }) => slug)).toEqual(["v1-1", "v1-0"]);
  expect(pages[0]).toMatchObject({ title: "RelKit 1.1", versions: ["1.1.1", "1.1.0"] });
  expect(pages[0]!.body).toContain("## 1.1.1\n\n### Fixed\n\n- One fix.\n\n## 1.1.0");
  expect(pages.map(({ body }) => body).join("\n")).not.toContain("Not released yet");
});

test("a long minor version splits by patch, and a long release splits between changes", () => {
  const byPatch = changelogPages(sample, 80);
  expect(byPatch.map(({ slug }) => slug)).toEqual(["v1-1-1", "v1-1-0", "v1-0"]);
  const parts = changelogPages(sample, 50).filter(({ versions }) => versions[0] === "1.1.0");
  expect(parts.map(({ slug }) => slug)).toEqual(["v1-1-0", "v1-1-0-part-2"]);
  expect(parts[0]!.title).toBe("RelKit 1.1.0 (part 1 of 2)");
  expect(parts[1]!.body).toBe("## 1.1.0\n\n### New (continued)\n\n- Second feature.");
});

test("text outside code is escaped for MDX and code is left alone", () => {
  expect(escapeMdx("Use `<T>` and {x} with <b>")).toBe("Use `<T>` and &#123;x&#125; with &lt;b>");
  expect(escapeMdx("```ts\nconst a = {};\n```\n{y}")).toBe(
    "```ts\nconst a = {};\n```\n&#123;y&#125;",
  );
  expect(escapeMdx("``a ` {b}`` {c}")).toBe("``a ` {b}`` &#123;c&#125;");
});

test("every release is on a committed page, and the current version has an entry", () => {
  const { version } = JSON.parse(
    readFileSync(resolve(root, "packages/relkit/package.json"), "utf8"),
  ) as { version: string };
  const committed = new Map(
    readdirSync(directory)
      .filter((name) => name.endsWith(".mdx"))
      .map((name) => [name, readFileSync(resolve(directory, name), "utf8")]),
  );
  expect([...committed.keys()].sort()).toEqual(
    ["index.mdx", ...changelogSlugs.map((slug) => `${slug}.mdx`)].sort(),
  );
  const releases = changelogReleases(source).map((release) => release.version);
  expect(releases).toContain(version);
  for (const release of releases)
    expect(
      [...committed.values()].some((page) => page.includes(`\n## ${release}`)),
      release,
    ).toBe(true);
  expect(committed.get("index.mdx")).toContain(`](/docs/changelog/${changelogSlugs[0]})`);
});

test("every changelog page stays under 50,000 characters and loses no change", () => {
  const files = renderChangelog(source);
  for (const [path, page] of files) expect(page.length, path).toBeLessThan(50_000);
  for (const name of readdirSync(directory))
    expect(readFileSync(resolve(directory, name), "utf8").length, name).toBeLessThan(50_000);
  const changes = (text: string) => text.split("\n").filter((line) => line.startsWith("- ")).length;
  const released = source.slice(source.search(/^## \d/mu));
  const paged = changelogPages(source)
    .map(({ body }) => body)
    .join("\n");
  expect(changes(paged)).toBe(changes(released));
});
