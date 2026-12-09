/** Checks the split API reference: page size, one page per public symbol and export coverage. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { apiEntries } from "../scripts/api-entries.js";
import { splitReference } from "../scripts/api-reference.js";
import { captionedExamples } from "../scripts/api-symbol-page.js";
import { contentFiles } from "../scripts/generation-files.js";
import type { PublicImport } from "../scripts/public-api.types.js";

const api = resolve(import.meta.dir, "../content/docs/api");
/** Pages that are not split yet, with the task that splits them. */
const unsplit: Readonly<Record<string, string>> = { "cli.mdx": "P3-04: one CLI page per command" };

test("no file under content/docs/api exceeds 50,000 characters", async () => {
  const files = await contentFiles(api);
  expect(files.length).toBeGreaterThan(2000);
  const large: string[] = [];
  for (const file of files) {
    const path = relative(api, file);
    const size = (await readFile(file, "utf8")).length;
    if (size > 50_000 && !(path in unsplit)) large.push(`${path}: ${size}`);
  }
  expect(large).toEqual([]);
}, 30_000);

const page = [
  "---",
  "title: Cache API",
  "---",
  "",
  "## `define.ts`",
  "",
  "### defineCache",
  "",
  "Defines a cache.",
  "",
  "**Example**",
  "",
  "```ts",
  "### not a heading",
  "```",
  "",
  "[Source](https://github.com/rel-kit/relkit/blob/main/packages/relkit/src/cache/define.ts#L1)",
  "",
  "### CacheError (class)",
  "",
  "A cache failure.",
  "",
  "[Source](https://github.com/rel-kit/relkit/blob/main/packages/relkit/src/cache/error.ts#L1)",
  "",
  "### code (property)",
  "",
  "[Source](https://github.com/rel-kit/relkit/blob/main/packages/relkit/src/cache/error.ts#L2)",
  "",
  "### internalHelper",
  "",
  "[Source](https://github.com/rel-kit/relkit/blob/main/packages/relkit/src/cache/define.ts#L9)",
].join("\n");

/** One public import of `relkit/cache` that exports the given declarations. */
function cacheImport(names: readonly [string, string][]): PublicImport {
  return {
    packageName: "relkit/cache",
    description: "Cache",
    directory: "packages/relkit",
    specifier: "relkit/cache",
    source: "packages/relkit/src/cache/index.ts",
    internal: false,
    symbols: names.map(([name, source]) => ({
      name,
      original: name,
      source: `packages/relkit/src/cache/${source}`,
      line: 1,
      description: `${name} summary.`,
      examples: [],
      value: true,
    })),
  };
}

test("members stay with their parent and fenced headings are not entries", () => {
  const entries = apiEntries(page);
  expect(entries.map(({ name }) => name)).toEqual(["defineCache", "CacheError", "internalHelper"]);
  expect(entries[1]!.members.map(({ name }) => name)).toEqual(["code"]);
  expect(entries[1]!.anchor).toBe("cacheerror-class");
});

test("each public symbol gets a page and its old anchor; internals get neither", async () => {
  const inventory = [
    cacheImport([
      ["defineCache", "define.ts"],
      ["CacheError", "error.ts"],
    ]),
  ];
  const { files, dropped } = await splitReference(new Map([["cache", page]]), inventory, new Set());
  expect([...files.keys()].filter((path) => path.startsWith("docs/api/cache/")).sort()).toEqual([
    "docs/api/cache/cacheerror.mdx",
    "docs/api/cache/definecache.mdx",
  ]);
  expect(files.get("docs/api/cache/cacheerror.mdx")).toContain("## Members\n\n### code");
  const index = files.get("docs/api/cache.mdx")!;
  expect(index).toContain('<a id="cacheerror-class"></a>[CacheError](/docs/api/cache/cacheerror)');
  expect(index).not.toContain("internalHelper");
  expect(dropped.get("cache")).toEqual(["internalHelper"]);
});

test("generation fails when a public symbol has no page", async () => {
  const inventory = [cacheImport([["undocumentedApi", "define.ts"]])];
  await expect(splitReference(new Map([["cache", page]]), inventory, new Set())).rejects.toThrow(
    "Public API without a symbol page",
  );
});

test("no heading under content/docs/api names a source file", async () => {
  const offenders: string[] = [];
  for (const file of await contentFiles(api)) {
    let fence = false;
    for (const line of (await readFile(file, "utf8")).split("\n")) {
      if (/^`{3,}/u.test(line)) fence = !fence;
      if (!fence && /^#{2,3} .*\.tsx?`?$/u.test(line))
        offenders.push(`${relative(api, file)}: ${line}`);
    }
  }
  expect(offenders).toEqual([]);
}, 30_000);

test("no API page carries a four-backtick fence", async () => {
  const offenders: string[] = [];
  for (const file of await contentFiles(api))
    if (/^````/mu.test(await readFile(file, "utf8"))) offenders.push(relative(api, file));
  expect(offenders).toEqual([]);
}, 30_000);

test("a captioned example becomes text above one ordinary fence", () => {
  const body = ["```ts", "A GET route", "```ts", "const a = 1", "```", "", "```", "**Signature**"];
  expect(captionedExamples(body)).toEqual([
    "A GET route",
    "",
    "```ts",
    "const a = 1",
    "```",
    "**Signature**",
  ]);
  const raw = [
    "````ts",
    "A GET route",
    "```ts",
    "const a = 1",
    "````",
    "",
    "````",
    "",
    "**Signature**",
  ];
  expect(captionedExamples(raw)).toEqual([
    "A GET route",
    "",
    "```ts",
    "const a = 1",
    "```",
    "",
    "**Signature**",
  ]);
  expect(captionedExamples(["```ts", "const a = 1", "```"])).toEqual([
    "```ts",
    "const a = 1",
    "```",
  ]);
});

test("signatures put one parameter per line when they pass 80 columns", async () => {
  const long = [
    "declare const defineCache: <const Id extends string, const Value>(options: CacheOptions<Id, Value>, extra: CacheExtra) => Cache<Id, Value>",
  ].join("");
  const signature = ["**Signature**", "", "```ts", long, "```"];
  const source = "packages/relkit/src/cache/define.ts";
  const entryPage = [
    "### defineCache",
    "",
    ...signature,
    "",
    `[Source](https://github.com/rel-kit/relkit/blob/main/${source}#L1)`,
  ].join("\n");
  const { files } = await splitReference(
    new Map([["cache", entryPage]]),
    [cacheImport([["defineCache", "define.ts"]])],
    new Set(),
  );
  expect(files.get("docs/api/cache/definecache.mdx")).toContain(
    "(\n  options: CacheOptions<Id, Value>,\n  extra: CacheExtra,\n) =>",
  );
});
