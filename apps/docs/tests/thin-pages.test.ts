import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { parseInventory, type InventoryRow } from "../lib/docs-inventory.js";
import { thinPageLines, thinPageProblems } from "../lib/thin-pages.js";
import { authoredPages } from "../scripts/check-inventory.js";

const app = resolve(import.meta.dir, "..");
const page = (type: string, lines: number) =>
  `---\ntype: ${type}\n---\n${"line\n".repeat(lines - 3)}`;
const row = (path: string, notes = "") => ({ path, notes }) as InventoryRow;

test("a page under the thin-page line count needs the index type or a thin-ok inventory note", () => {
  const pages = new Map([
    ["a.mdx", page("how-to", thinPageLines - 1)],
    ["b.mdx", page("index", 10)],
    ["c.mdx", page("how-to", thinPageLines)],
  ]);
  expect(thinPageProblems([], pages)).toEqual([
    `a.mdx: ${thinPageLines - 1} lines is under ${thinPageLines}. Extend the page, or start its inventory notes with "thin-ok: " and the reason.`,
  ]);
  expect(thinPageProblems([row("a.mdx", "thin-ok: lookup table")], pages)).toEqual([]);
});

test("a stale or empty thin-ok note is reported", () => {
  const pages = new Map([
    ["a.mdx", page("how-to", 60)],
    ["b.mdx", page("how-to", 10)],
  ]);
  const rows = [row("a.mdx", "thin-ok: old"), row("b.mdx", "thin-ok: ")];
  expect(thinPageProblems(rows, pages)).toEqual([
    'a.mdx: has a "thin-ok:" note but is not a thin page.',
    'b.mdx: "thin-ok:" needs a reason.',
  ]);
});

test("every authored page in the repository is long enough, an index or a listed exception", async () => {
  const rows = parseInventory(await Bun.file(resolve(app, "data/docs-inventory.csv")).text());
  const sources = new Map<string, string>();
  for (const path of (await authoredPages(app)).keys())
    sources.set(path, await Bun.file(resolve(app, path)).text());
  expect(thinPageProblems(rows, sources)).toEqual([]);
});
