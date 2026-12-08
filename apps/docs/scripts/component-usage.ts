/**
 * Reports, per authored page, the Blume components it uses and the content shapes a component
 * fits better (see `page-templates/components.md`).
 *
 * - no flag: one line per page, then the totals.
 * - `--json`: the totals as JSON, for `data/docs-baseline.json`.
 * - `--write-inventory`: fills the `components` column of `data/docs-inventory.csv`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { candidateCounts, candidates, componentsUsed } from "../lib/component-usage.js";
import { componentCandidates } from "../lib/component-usage.js";
import { inventoryColumns, parseCsv } from "../lib/docs-inventory.js";
import { authoredPages } from "./check-inventory.js";

const PARTIAL = /<include>\s*(\/_(?:setup|frontend)\/[^<\s]+)\s*<\/include>/gu;

/**
 * Reads a page with its authored partials (`content/_setup`, `content/_frontend`) spliced in.
 * @param app - Docs app directory.
 * @param path - Page path relative to the app.
 * @returns Page source; a partial that cannot be read stays as written.
 */
export function pageSource(app: string, path: string): string {
  const expand = (source: string, depth: number): string =>
    depth > 3
      ? source
      : source.replace(PARTIAL, (include, partial: string) => {
          try {
            return expand(readFileSync(resolve(app, `content${partial}`), "utf8"), depth + 1);
          } catch {
            return include;
          }
        });
  return expand(readFileSync(resolve(app, path), "utf8"), 0);
}

/** Usage of one page. */
export interface PageUsage {
  readonly path: string;
  readonly components: readonly string[];
  readonly candidates: Readonly<Record<(typeof componentCandidates)[number], number>>;
}

/**
 * Measures every authored page.
 * @param app - Docs app directory.
 * @returns One entry per authored page, in path order.
 */
export async function componentUsage(app: string): Promise<PageUsage[]> {
  const pages = [...(await authoredPages(app)).keys()].sort();
  return pages.map((path) => {
    const source = pageSource(app, path);
    return { path, components: componentsUsed(source), candidates: candidateCounts(source) };
  });
}

/**
 * Sums page usage.
 * @param usage - Entries from `componentUsage`.
 * @returns Pages per component, pages without a component, and pages and instances per candidate.
 */
export function usageTotals(usage: readonly PageUsage[]) {
  const pagesByComponent: Record<string, number> = {};
  for (const page of usage)
    for (const name of page.components) pagesByComponent[name] = (pagesByComponent[name] ?? 0) + 1;
  const candidatePages = Object.fromEntries(
    componentCandidates.map((kind) => [
      kind,
      {
        pages: usage.filter((page) => page.candidates[kind] > 0).length,
        instances: usage.reduce((sum, page) => sum + page.candidates[kind], 0),
      },
    ]),
  );
  return {
    pages: usage.length,
    pagesWithoutComponents: usage.filter((page) => page.components.length === 0).length,
    pagesByComponent: Object.fromEntries(
      Object.entries(pagesByComponent).sort(([left], [right]) => left.localeCompare(right)),
    ),
    candidates: candidatePages,
  };
}

function csvField(value: string): string {
  return /[",\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * Rewrites the inventory with its `components` column filled from the candidates of each page.
 * Adds the column when the file does not have it yet; every other field is kept as it is.
 * @param app - Docs app directory.
 * @param usage - Entries from `componentUsage`.
 */
export function writeInventory(app: string, usage: readonly PageUsage[]): void {
  const file = resolve(app, "data/docs-inventory.csv");
  const [header, ...records] = parseCsv(readFileSync(file, "utf8"));
  const at = inventoryColumns.indexOf("components");
  const byPath = new Map(usage.map((page) => [page.path, page]));
  const rows = records.map((fields) => {
    const page = byPath.get(fields[0]!);
    const value = page === undefined ? "" : candidates(pageSource(app, page.path)).join(" ");
    return [...fields.slice(0, at), value];
  });
  if (header?.slice(0, at).join(",") !== inventoryColumns.slice(0, at).join(","))
    throw new Error("Inventory header does not match the inventory columns.");
  const lines = [inventoryColumns, ...rows].map((fields) => fields.map(csvField).join(","));
  writeFileSync(file, `${lines.join("\n")}\n`);
}

if (import.meta.main) {
  const app = resolve(import.meta.dir, "..");
  const usage = await componentUsage(app);
  const totals = usageTotals(usage);
  if (process.argv.includes("--write-inventory")) writeInventory(app, usage);
  if (process.argv.includes("--json")) console.log(JSON.stringify(totals, null, 2));
  else {
    for (const page of usage) {
      const flags = componentCandidates
        .filter((kind) => page.candidates[kind] > 0)
        .map((kind) => `${kind} ${page.candidates[kind]}`);
      console.log(
        `${page.path}: ${page.components.join(", ") || "no components"}` +
          (flags.length > 0 ? ` | candidates: ${flags.join(", ")}` : ""),
      );
    }
    console.log(
      `\n${totals.pages} authored pages; ${totals.pagesWithoutComponents} use no component.`,
    );
    for (const [name, pages] of Object.entries(totals.pagesByComponent))
      console.log(`${name}: ${pages} pages`);
    for (const kind of componentCandidates)
      console.log(
        `${kind} candidates: ${totals.candidates[kind]!.instances} on ${totals.candidates[kind]!.pages} pages`,
      );
  }
}
