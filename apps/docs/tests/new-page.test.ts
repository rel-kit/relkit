/** `bun run docs:new` on a temporary copy of the docs app's catalogs, so no page lands in content. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseInventory, inventoryProblems } from "../lib/docs-inventory.js";
import { normalizePagePath, scaffoldPage } from "../lib/new-page.js";
import { frontmatterValue, pageTypeProblem } from "../lib/page-types.js";

const real = resolve(import.meta.dir, "..");
let app = "";

beforeAll(() => {
  app = mkdtempSync(join(tmpdir(), "docs-new-"));
  cpSync(join(real, "page-templates"), join(app, "page-templates"), { recursive: true });
  mkdirSync(join(app, "scripts"));
  for (const name of readdirSync(join(real, "scripts")))
    if (name.endsWith("catalog.ts") || name === "installation-coverage.json")
      cpSync(join(real, "scripts", name), join(app, "scripts", name));
  mkdirSync(join(app, "data"));
  cpSync(join(real, "data/docs-inventory.csv"), join(app, "data/docs-inventory.csv"));
});
afterAll(() => rmSync(app, { recursive: true, force: true }));

test("normalizes site, content and file paths", () => {
  for (const input of [
    "/docs/learn/x",
    "content/docs/learn/x.mdx",
    "apps/docs/content/docs/learn/x",
  ])
    expect(normalizePagePath(input)).toBe("docs/learn/x");
});

test("creates the page and registers it in the catalog, inventory and coverage", async () => {
  const { page, changed, todo } = await scaffoldPage(app, "how-to", "docs/learn/scratch-page");
  expect(changed).toHaveLength(4);
  expect(todo).toContain("TODO");
  const source = readFileSync(join(app, "content", `${page}.mdx`), "utf8");
  expect(frontmatterValue(source, "type")).toBe("how-to");
  expect(frontmatterValue(source, "title")).toStartWith("TODO");
  expect(pageTypeProblem(`${page}.mdx`, source)).toBeUndefined();
  const catalog = readFileSync(join(app, "scripts/learn-guide-catalog.ts"), "utf8");
  expect(catalog).toContain('"scratch-page"');
  expect(catalog).toContain('relation("docs/learn/scratch-page", ["app"], [])');
  const coverage = JSON.parse(
    readFileSync(join(app, "scripts/installation-coverage.json"), "utf8"),
  );
  expect(coverage[page]).toEqual(["update", "concept", ""]);
  const row = parseInventory(readFileSync(join(app, "data/docs-inventory.csv"), "utf8")).at(-1)!;
  const lines = source.split("\n").length - 1;
  expect(inventoryProblems([row], new Map([[row.path, lines]]))).toEqual([]);
});

test("fills a guide group that sits in the main guide catalog", async () => {
  await scaffoldPage(app, "troubleshooting", "guides/testing/fix-a-failing-test");
  expect(readFileSync(join(app, "scripts/guide-catalog.ts"), "utf8")).toContain(
    '"fix-a-failing-test"',
  );
});

test("refuses generated types and paths, existing pages and unknown groups", async () => {
  expect(scaffoldPage(app, "reference", "docs/learn/x")).rejects.toThrow("cannot be scaffolded");
  expect(scaffoldPage(app, "how-to", "docs/api/x")).rejects.toThrow("generated");
  expect(scaffoldPage(app, "how-to", "docs/learn/Bad_Name")).rejects.toThrow("lowercase");
  expect(scaffoldPage(app, "how-to", "docs/learn/scratch-page")).rejects.toThrow("already exists");
  expect(scaffoldPage(app, "how-to", "docs/build/nothing-here/x")).rejects.toThrow("No catalog");
});
