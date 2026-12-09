/**
 * The thin-page rule: an authored page under 50 lines is a stub unless it is an index page or its
 * inventory row starts its `notes` with `thin-ok: ` and the reason the page is short.
 */
import type { InventoryRow } from "./docs-inventory.js";
import { frontmatterValue } from "./page-types.js";

/** Pages with fewer lines than this are thin. */
export const thinPageLines = 50;

/** Start of the inventory note that exempts a short page. */
export const thinExceptionPrefix = "thin-ok: ";

/**
 * Lists thin pages that are not exempt, and exemptions that no longer apply.
 * @param rows - Parsed inventory rows.
 * @param pages - Authored page sources by path relative to the docs app.
 * @returns One message per problem; empty when every short page is an index or an exception.
 */
export function thinPageProblems(
  rows: readonly InventoryRow[],
  pages: ReadonlyMap<string, string>,
): string[] {
  const problems: string[] = [];
  const exceptions = new Map(
    rows
      .filter((row) => row.notes.startsWith(thinExceptionPrefix))
      .map((row) => [row.path, row.notes.slice(thinExceptionPrefix.length).trim()]),
  );
  for (const [path, source] of pages) {
    const lines = source.split("\n").length - 1;
    const thin = lines < thinPageLines && frontmatterValue(source, "type") !== "index";
    const reason = exceptions.get(path);
    if (thin && reason === undefined)
      problems.push(
        `${path}: ${lines} lines is under ${thinPageLines}. Extend the page, or start its inventory notes with "${thinExceptionPrefix}" and the reason.`,
      );
    if (!thin && reason !== undefined)
      problems.push(`${path}: has a "${thinExceptionPrefix.trim()}" note but is not a thin page.`);
    if (reason === "") problems.push(`${path}: "${thinExceptionPrefix.trim()}" needs a reason.`);
  }
  return problems;
}
