/**
 * Text edits that `bun run docs:new` makes to the navigation catalogs in `scripts`. The catalogs
 * are plain TypeScript, so each edit is a targeted string rewrite that Prettier then formats.
 */

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/**
 * Appends a page slug to the `group(...)` call that lists a directory.
 * @param source - Catalog source text.
 * @param directory - Group directory, such as `docs/learn`.
 * @param slug - Page file name without its extension.
 * @returns The new source, `undefined` when the source has no group for the directory.
 * @throws When the group already lists the slug.
 */
export function addPageToGroup(
  source: string,
  directory: string,
  slug: string,
): string | undefined {
  const pattern = new RegExp(
    `group\\(\\s*"${escapeRegExp(directory)}",\\s*"[^"]*",\\s*"[^"]*",\\s*\\[[\\s\\S]*?\\]\\s*\\)`,
    "u",
  );
  const call = pattern.exec(source);
  if (call === null) return undefined;
  if (call[0].includes(`"${slug}"`)) throw new Error(`${directory} already lists "${slug}".`);
  const close = call[0].lastIndexOf("]");
  const head = call[0].slice(0, close).replace(/,?\s*$/u, "");
  const edited = `${head}, "${slug}"${call[0].slice(close)}`;
  return source.slice(0, call.index) + edited + source.slice(call.index + call[0].length);
}

/**
 * Adds a source relation for a page to the first relations array in a catalog.
 * @param source - Catalog source text.
 * @param path - Page path without `content/` and `.mdx`, such as `docs/learn/start`.
 * @returns The new source.
 * @throws When the catalog has no relations array or already relates the page.
 */
export function addRelation(source: string, path: string): string {
  if (source.includes(`relation("${path}"`))
    throw new Error(`The catalog already relates "${path}".`);
  const open = /const \w*[rR]elations = \[/u.exec(source);
  const close = open === null ? -1 : source.indexOf("\n]", open.index);
  if (open === null || close < 0) throw new Error("The catalog has no relations array.");
  return `${source.slice(0, close)}\n  relation("${path}", ["app"], []),${source.slice(close)}`;
}
