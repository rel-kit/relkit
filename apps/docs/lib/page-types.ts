/**
 * The page types a routed docs page may declare in its `type` frontmatter field.
 * `type` is Blume's built-in content-type field, so `frontmatter.extend` cannot restrict it;
 * `scripts/check-page-types.ts` enforces this list instead.
 */
export const pageTypes = [
  "quickstart",
  "tutorial",
  "how-to",
  "concept",
  "overview",
  "reference",
  "troubleshooting",
  "upgrade",
  "index",
  "project",
] as const;

/** One allowed page type. */
export type PageType = (typeof pageTypes)[number];

/** Blume content types that are not page types, keyed by the content folder that may use them. */
export const contentTypesByFolder: Readonly<Record<string, string>> = { blog: "blog" };

/**
 * Reads one top-level scalar from a page's YAML frontmatter.
 * @param source - Page source, starting with its frontmatter fence.
 * @param key - Top-level frontmatter key.
 * @returns The unquoted value, or `undefined` when the page has no frontmatter or no such key.
 */
export function frontmatterValue(source: string, key: string): string | undefined {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(source)?.[1];
  if (block === undefined) return undefined;
  for (const line of block.split(/\r?\n/u)) {
    if (!line.startsWith(`${key}:`)) continue;
    const value = line
      .slice(key.length + 1)
      .replace(/\s+#.*$/u, "")
      .trim();
    return value.replace(/^(["'])(.*)\1$/u, "$2");
  }
  return undefined;
}

/**
 * Explains why a page's `type` is missing or not allowed, if it is.
 * Every routed page outside the blog declares a page type; a blog post may leave `type` out.
 * @param path - Page path relative to the content root, with forward slashes.
 * @param source - Page source.
 * @returns A message naming the page and the problem, or `undefined` when the type is allowed.
 */
export function pageTypeProblem(path: string, source: string): string | undefined {
  const type = frontmatterValue(source, "type");
  const folderType = contentTypesByFolder[path.split("/", 1)[0]!];
  if (type === undefined)
    return folderType === undefined
      ? `${path}: type is missing. Add one of: ${pageTypes.join(", ")}.`
      : undefined;
  if ((pageTypes as readonly string[]).includes(type)) return undefined;
  if (folderType === type) return undefined;
  return `${path}: type "${type}" is not a page type. Use one of: ${pageTypes.join(", ")}.`;
}
