/**
 * Checks `data/docs-inventory.csv` against the content tree: every authored page has a row,
 * every row points at a file, and each column holds an allowed value.
 * Authored pages under 50 lines must be index pages or carry a `thin-ok:` note (`lib/thin-pages.ts`).
 * Authored pages are the routed pages outside the generated trees (`docs/api`, `docs/changelog` and
 * `docs/errors`) and outside the unrouted partial folders, whose names start with `_`.
 */
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { inventoryProblems, parseInventory } from "../lib/docs-inventory.js";
import { thinPageProblems } from "../lib/thin-pages.js";
import { contentFiles } from "./generation-files.js";

/**
 * Lists the authored pages with their line counts.
 * @param app - Docs app directory.
 * @returns Line count by page path relative to the app, with forward slashes.
 */
export async function authoredPages(app: string): Promise<Map<string, number>> {
  const pages = new Map<string, number>();
  for (const file of await contentFiles(resolve(app, "content"))) {
    const path = relative(app, file).split(sep).join("/");
    if (!/\.mdx?$/u.test(path) || path.split("/").some((part) => part.startsWith("_"))) continue;
    if (/^content\/docs\/(?:api|changelog|errors)\//u.test(path)) continue;
    pages.set(path, readFileSync(file, "utf8").split("\n").length - 1);
  }
  return pages;
}

if (import.meta.main) {
  const app = resolve(import.meta.dir, "..");
  const rows = parseInventory(readFileSync(resolve(app, "data/docs-inventory.csv"), "utf8"));
  const pages = await authoredPages(app);
  const sources = new Map(
    [...pages.keys()].map((path) => [path, readFileSync(resolve(app, path), "utf8")]),
  );
  const problems = [...inventoryProblems(rows, pages), ...thinPageProblems(rows, sources)];
  if (problems.length > 0) {
    console.error(`Page inventory problems:\n${problems.join("\n")}`);
    process.exit(1);
  }
  const count = (column: "actual_type" | "action") => {
    const totals = new Map<string, number>();
    for (const row of rows) totals.set(row[column], (totals.get(row[column]) ?? 0) + 1);
    return [...totals]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([value, total]) => `${value} ${total}`)
      .join(", ");
  };
  console.log(`Page inventory covers ${rows.length} authored pages.`);
  console.log(`actual_type: ${count("actual_type")}`);
  console.log(`action: ${count("action")}`);
}
