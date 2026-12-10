/**
 * Reads and validates `data/docs-inventory.csv`, the page inventory that every Phase 2 content
 * move of the docs revamp works from: one row per authored page and per blog post.
 */
import { pageTypes } from "./page-types.js";

/** Inventory columns, in file order. */
export const inventoryColumns = [
  "path",
  "url",
  "title",
  "section",
  "lines",
  "actual_type",
  "target_type",
  "action",
  "target_section",
  "target_url",
  "merge_target",
  "phase2_task",
  "notes",
  "components",
  "done",
] as const;

/** Values of the `components` column: content shapes `scripts/component-usage.ts` flags. */
export const inventoryComponents = ["type-table", "code-group", "tree", "diff"] as const;

/** What happens to a page. A changed URL is at least a `move`. */
export const inventoryActions = [
  "keep",
  "retitle",
  "split",
  "merge-into",
  "move",
  "rewrite",
  "delete",
] as const;

/**
 * Actions that take the page away from its path. A row marked `done` with one of these points at a
 * file that no longer exists; a `move` row then covers the page at its `target_url`.
 */
export const inventoryGoneActions = ["merge-into", "delete", "move"] as const;

/** Sections of the target sitemap. */
export const targetSections = [
  "Get started",
  "Concepts",
  "Build",
  "Run and operate",
  "Guides",
  "Integrations",
  "Reference",
  "Project",
] as const;

/** One inventory row, keyed by column name. */
export type InventoryRow = Readonly<Record<(typeof inventoryColumns)[number], string>>;

/**
 * Quotes one CSV field when it holds a quote, a comma or a line break.
 * @param value - Field text. @returns The field as written in the file.
 */
export function csvField(value: string): string {
  return /[",\n]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/**
 * Parses CSV text with quoted fields, doubled quotes and line breaks inside quotes.
 * @param text - CSV source.
 * @returns Records of fields, without blank trailing lines.
 */
export function parseCsv(text: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (quoted) {
      if (character !== '"') field += character;
      else if (text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else quoted = false;
    } else if (character === '"') quoted = true;
    else if (character === ",") {
      record.push(field);
      field = "";
    } else if (character === "\n") {
      record.push(field.replace(/\r$/u, ""));
      records.push(record);
      record = [];
      field = "";
    } else field += character;
  }
  if (field !== "" || record.length > 0) records.push([...record, field]);
  return records.filter((fields) => fields.some((value) => value !== ""));
}

/**
 * Turns inventory CSV text into rows.
 * @param text - Contents of `docs-inventory.csv`.
 * @returns One row per record after the header.
 * @throws When the header is not exactly the inventory columns or a record has another width.
 */
export function parseInventory(text: string): InventoryRow[] {
  const [header, ...records] = parseCsv(text);
  if (header?.join(",") !== inventoryColumns.join(","))
    throw new Error(`Inventory header must be: ${inventoryColumns.join(",")}`);
  return records.map((fields, index) => {
    if (fields.length !== inventoryColumns.length)
      throw new Error(`Inventory row ${index + 2} has ${fields.length} fields.`);
    return Object.fromEntries(
      inventoryColumns.map((column, at) => [column, fields[at]!]),
    ) as InventoryRow;
  });
}

/**
 * The URL a content file is routed at.
 * @param path - Page path relative to the docs app, such as `content/docs/modules/jobs/index.mdx`.
 * @returns The site path, such as `/docs/modules/jobs`.
 */
export function pageUrl(path: string): string {
  return path
    .replace(/^content/u, "")
    .replace(/\.mdx?$/u, "")
    .replace(/\/index$/u, "");
}

/**
 * Lists everything wrong with the inventory.
 * @param rows - Parsed inventory rows.
 * @param authored - Authored page paths relative to the docs app, with their line counts.
 * @returns One message per problem; empty when the inventory is sound.
 */
export function inventoryProblems(
  rows: readonly InventoryRow[],
  authored: ReadonlyMap<string, number>,
): string[] {
  const problems: string[] = [];
  const paths = new Set(rows.map((row) => row.path));
  const includes = (list: readonly string[], value: string) => list.includes(value);
  const moved = new Set(
    rows.filter((row) => row.done === "yes" && row.action === "move").map((row) => row.target_url),
  );
  for (const path of authored.keys())
    if (!paths.has(path) && !moved.has(pageUrl(path)))
      problems.push(`${path}: authored page has no inventory row.`);
  const seen = new Set<string>();
  for (const row of rows) {
    const fail = (message: string) => problems.push(`${row.path}: ${message}`);
    if (seen.has(row.path)) fail("more than one inventory row.");
    seen.add(row.path);
    if (row.done !== "" && row.done !== "yes") fail('done must be "yes" or empty.');
    if (row.done === "yes" && row.phase2_task === "") fail("done needs its phase2_task.");
    const gone = row.done === "yes" && includes(inventoryGoneActions, row.action);
    if (gone && authored.has(row.path))
      fail(`done, but a ${row.action} page is still at its path.`);
    if (!gone && !authored.has(row.path)) {
      fail("inventory row points at a missing file.");
      continue;
    }
    if (row.url !== pageUrl(row.path)) fail(`url must be ${pageUrl(row.path)}.`);
    if (!gone && row.lines !== String(authored.get(row.path)))
      fail(`lines is ${row.lines}; the file has ${authored.get(row.path)}.`);
    if (row.title === "" || row.section === "") fail("title and section are required.");
    if (row.actual_type !== "mixed" && !includes(pageTypes, row.actual_type))
      fail(`actual_type "${row.actual_type}" is not a page type or mixed.`);
    if (row.actual_type === "mixed" && !row.notes.startsWith("mixed: "))
      fail("a mixed page lists the types found at the start of notes.");
    if (!includes(pageTypes, row.target_type))
      fail(`target_type "${row.target_type}" is not a page type.`);
    if (!includes(inventoryActions, row.action)) fail(`action "${row.action}" is not allowed.`);
    if (!includes(targetSections, row.target_section))
      fail(`target_section "${row.target_section}" is not in the target sitemap.`);
    if (!row.target_url.startsWith("/")) fail("target_url must be a site path.");
    if (!/^(?:P2-\d\d)?$/u.test(row.phase2_task))
      fail("phase2_task must be a P2 task ID or empty.");
    const stays = row.target_url === row.url;
    if ((row.action === "keep" || row.action === "retitle") && !stays)
      fail(`${row.action} cannot change the URL; use move.`);
    if (row.action === "move" && stays) fail("move must change the URL.");
    if (row.phase2_task === "" && !stays) fail("a URL change needs its phase2_task.");
    if (row.action === "merge-into") {
      if (row.merge_target !== "new" && !paths.has(row.merge_target))
        fail("merge_target must be an inventory path, or new for a page that does not exist yet.");
      if (row.merge_target === row.path) fail("a page cannot merge into itself.");
    } else if (row.merge_target !== "") fail("merge_target is only for merge-into.");
    if (row.action === "delete" && row.notes === "") fail("delete needs its redirect in notes.");
    for (const flag of row.components.split(" ").filter(Boolean))
      if (!includes(inventoryComponents, flag)) fail(`components "${flag}" is not a candidate.`);
  }
  return problems;
}
