import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  inventoryColumns,
  inventoryProblems,
  pageUrl,
  parseCsv,
  parseInventory,
  type InventoryRow,
} from "../lib/docs-inventory.js";
import { authoredPages, writeInventoryLines } from "../scripts/check-inventory.js";

const app = resolve(import.meta.dir, "..");
const row = (values: Partial<InventoryRow>): InventoryRow => ({
  path: "content/docs/modules/cache/define.mdx",
  url: "/docs/modules/cache/define",
  title: "Define a cache",
  section: "Modules: cache",
  lines: "10",
  actual_type: "how-to",
  target_type: "how-to",
  action: "move",
  target_section: "Build",
  target_url: "/docs/build/cache/define",
  merge_target: "",
  phase2_task: "P2-07",
  notes: "",
  components: "",
  done: "",
  ...values,
});
const authored = new Map([["content/docs/modules/cache/define.mdx", 10]]);

test("the committed inventory has one sound row for each of the authored pages", async () => {
  const rows = parseInventory(await Bun.file(resolve(app, "data/docs-inventory.csv")).text());
  const pages = await authoredPages(app);
  expect(inventoryProblems(rows, pages)).toEqual([]);
});

test("an authored page without a row and a row without a file are both reported", () => {
  expect(inventoryProblems([], authored)).toEqual([
    "content/docs/modules/cache/define.mdx: authored page has no inventory row.",
  ]);
  expect(inventoryProblems([row({})], new Map())).toEqual([
    "content/docs/modules/cache/define.mdx: inventory row points at a missing file.",
  ]);
  expect(inventoryProblems([row({})], authored)).toEqual([]);
});

test("column values are restricted", () => {
  const problems = (values: Partial<InventoryRow>) =>
    inventoryProblems([row(values)], authored).join("\n");
  expect(problems({ actual_type: "banana" })).toContain("actual_type");
  expect(problems({ target_type: "mixed" })).toContain("target_type");
  expect(problems({ actual_type: "mixed" })).toContain("lists the types found");
  expect(problems({ action: "keep" })).toContain("cannot change the URL");
  expect(problems({ action: "merge-into" })).toContain("merge_target");
  expect(problems({ phase2_task: "" })).toContain("phase2_task");
  expect(problems({ target_section: "Modules" })).toContain("target_section");
  expect(problems({ lines: "11" })).toContain("the file has 10");
  expect(problems({ components: "type-table diff" })).toBe("");
  expect(problems({ components: "cards" })).toContain("components");
});

test("a done row may leave its path only when the page moved, merged or was deleted", () => {
  const merged = row({ action: "merge-into", merge_target: "new", done: "yes" });
  expect(inventoryProblems([merged], new Map())).toEqual([]);
  expect(inventoryProblems([merged], authored).join("\n")).toContain("still at its path");
  expect(inventoryProblems([row({ done: "yes" })], authored)).toEqual([
    "content/docs/modules/cache/define.mdx: done, but a move page is still at its path.",
  ]);
  const moved = new Map([["content/docs/build/cache/define.mdx", 10]]);
  expect(inventoryProblems([row({ done: "yes" })], moved)).toEqual([]);
  expect(
    inventoryProblems(
      [row({ action: "keep", target_url: "/docs/modules/cache/define", done: "yes" })],
      new Map(),
    ).join("\n"),
  ).toContain("missing file");
  expect(inventoryProblems([row({ done: "no" })], authored).join("\n")).toContain("done");
  expect(inventoryProblems([row({ phase2_task: "", done: "yes" })], authored).join("\n")).toContain(
    "done needs its phase2_task",
  );
});

test("CSV fields keep commas, quotes and line breaks inside quotes", () => {
  expect(parseCsv('a,"b, ""c""\nd",e\n\n')).toEqual([["a", 'b, "c"\nd', "e"]]);
  expect(() => parseInventory("path,url\n")).toThrow("Inventory header");
  expect(parseInventory(`${inventoryColumns.join(",")}\n`)).toEqual([]);
  expect(pageUrl("content/docs/modules/jobs/index.mdx")).toBe("/docs/modules/jobs");
});

test("--write-lines sets the lines column from the files and keeps every other field", () => {
  const app = mkdtempSync(join(tmpdir(), "docs-inventory-"));
  try {
    mkdirSync(join(app, "data"));
    const header = inventoryColumns.join(",");
    const fields = (lines: string) =>
      inventoryColumns
        .map((column) => (column === "lines" ? lines : column === "notes" ? '"a, ""b"""' : column))
        .join(",");
    writeFileSync(join(app, "data/docs-inventory.csv"), `${header}\n${fields("9")}\n`);
    expect(writeInventoryLines(app, new Map([["path", 12]]))).toBe(1);
    expect(readFileSync(join(app, "data/docs-inventory.csv"), "utf8")).toBe(
      `${header}\n${fields("12")}\n`,
    );
    expect(writeInventoryLines(app, new Map([["path", 12]]))).toBe(0);
  } finally {
    rmSync(app, { recursive: true, force: true });
  }
});
