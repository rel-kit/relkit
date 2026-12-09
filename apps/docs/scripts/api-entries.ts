/** Reads the `###` entries of a composed package reference, with the anchors Blume gives them today. */
import { extractHeadings } from "blume/core/sources/normalize.ts";
import { nextFenceState, type FenceState } from "blume/core/code-fences.ts";

/** One docgen entry: a declaration, its contract text and the members docgen lists after it. */
export interface ApiEntry {
  /** Name without the kind docgen appends, such as `CacheDescriptor`. */
  readonly name: string;
  /** `interface`, `type alias`, `class` and so on; empty for a function or constant. */
  readonly kind: string;
  /** The heading's anchor on the composed page, such as `cachedescriptor-interface`. */
  readonly anchor: string;
  /** Repository-relative declaration file, read from the entry's source link. */
  readonly source: string | undefined;
  /** Lines after the heading, up to the next `##` or `###` heading. */
  readonly body: readonly string[];
  /** `(property)`, `(method)` and `(static method)` entries that follow a class or interface. */
  readonly members: readonly ApiEntry[];
}

const MEMBER_KINDS = new Set(["property", "method", "static method"]);
const SOURCE = /\[Source\]\(https:\/\/github\.com\/rel-kit\/relkit\/blob\/main\/([^#)]+)#L\d+\)/u;

/** Splits a composed reference into entries, attaching each member to the entry before it.
 * @param page - Composed reference, frontmatter included.
 * @returns Entries in page order; headings inside code fences are text, not entries. */
export function apiEntries(page: string): ApiEntry[] {
  const markdown = page.replace(/^---\n[\s\S]*?\n---\n/u, "");
  const headings = extractHeadings(markdown);
  const found: { depth: number; text: string; anchor: string; body: string[] }[] = [];
  let fence: FenceState = null;
  let offset = 0;
  for (const line of markdown.split("\n")) {
    const next = nextFenceState(line, fence);
    const outside = fence === null && next === null;
    fence = next;
    if (outside && /^#{1,6} /u.test(line)) {
      const heading = headings[offset++]!;
      if (heading.depth <= 3)
        found.push({ depth: heading.depth, text: heading.text, anchor: heading.slug, body: [] });
      else found.at(-1)?.body.push(line);
      continue;
    }
    found.at(-1)?.body.push(line);
  }
  const entries: { entry: ApiEntry; members: ApiEntry[] }[] = [];
  for (const { depth, text, anchor, body } of found) {
    if (depth !== 3) continue;
    const [, name = text, kind = ""] = /^(\S+)(?: \(([^)]+)\))?$/u.exec(text) ?? [];
    const trimmed = trimBlank(body);
    const source = trimmed.join("\n").match(SOURCE)?.[1];
    const members: ApiEntry[] = [];
    const entry: ApiEntry = { name, kind, anchor, source, body: trimmed, members };
    if (MEMBER_KINDS.has(kind) && entries.length > 0) entries.at(-1)!.members.push(entry);
    else entries.push({ entry, members });
  }
  return entries.map(({ entry }) => entry);
}

/** The key that joins an entry to a public export: its declaration file and name.
 * @param entry - Parsed entry. @returns `source:name`, or undefined without a source link. */
export function entryKey(entry: ApiEntry): string | undefined {
  return entry.source === undefined ? undefined : `${entry.source}:${entry.name}`;
}

/** The text before an entry's first bold section marker, which is docgen's description.
 * @param entry - Parsed entry. @returns Description paragraphs, possibly empty. */
export function entryDescription(entry: ApiEntry): string {
  const end = entry.body.findIndex((line) => /^\*\*[^*]+\*\*$/u.test(line) || SOURCE.test(line));
  return trimBlank(entry.body.slice(0, end < 0 ? entry.body.length : end))
    .join("\n")
    .trim();
}

/** The first sentence of a description, on one line, for an index table.
 * @param description - Description paragraphs. @returns One line; empty when there is none. */
export function summaryLine(description: string): string {
  const paragraph =
    description
      .split(/\n\s*\n/u)[0]
      ?.replace(/\s*\n\s*/gu, " ")
      .trim() ?? "";
  if (paragraph.startsWith("<") || paragraph.startsWith("```")) return "";
  const sentence = /^.+?[.!?](?=\s|$)/u.exec(paragraph)?.[0] ?? paragraph;
  return sentence.replaceAll("|", "\\|");
}

/** Removes leading and trailing blank lines.
 * @param lines - Markdown lines. @returns The same lines without surrounding blanks. */
export function trimBlank(lines: readonly string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === "") start += 1;
  while (end > start && lines[end - 1]!.trim() === "") end -= 1;
  return lines.slice(start, end);
}
