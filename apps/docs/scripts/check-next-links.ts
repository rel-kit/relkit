/**
 * Counts the routed pages that leave the reader with no way onward: neither a next link at the
 * foot of the page nor a "Related" section. The count must be zero.
 * The API reference and the error codes are looked up, not read in order, and a blog post ends at
 * the blog index, so `docs/api`, `docs/errors` and `blog` are not counted.
 */
import { readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import type { SidebarItemConfig } from "blume/schema";
import { pageUrl } from "../lib/docs-inventory.js";
import { frontmatterValue } from "../lib/page-types.js";
import { documentationSidebar } from "./generate-navigation.js";
import { contentFiles } from "./generation-files.js";

/**
 * Lists the sidebar's page routes in reading order, which is the order of the next links.
 * @param items - Sidebar rows.
 * @returns Every linked route, a group's own page before its rows.
 */
export function readingOrder(items: readonly SidebarItemConfig[]): string[] {
  return items.flatMap((item) =>
    typeof item === "string"
      ? [item]
      : [...(item.root ? [item.root] : []), ...readingOrder(item.items ?? [])],
  );
}

/**
 * Tells whether a page shows a "Related" section: the generated related links, a heading the
 * author wrote, or Blume's `related` frontmatter list.
 * @param source - Page source.
 * @returns Whether the page has the section.
 */
export function hasRelatedSection(source: string): boolean {
  return (
    source.includes("<include>/_snippets/generated/related/") ||
    /^## Related\b/mu.test(source) ||
    /^related:\s*(?:\n\s+-|\[)/mu.test(source)
  );
}

/**
 * Lists the pages with neither a next link nor a "Related" section.
 * @param pages - Page source by route.
 * @param order - Routes in reading order.
 * @returns The routes with no way onward, in the order given.
 */
export function deadEnds(pages: ReadonlyMap<string, string>, order: readonly string[]): string[] {
  return [...pages]
    .filter(([route, source]) => {
      const at = order.indexOf(route);
      const hasNext =
        frontmatterValue(source, "pagination") !== "false" && at >= 0 && at < order.length - 1;
      return !hasNext && !hasRelatedSection(source);
    })
    .map(([route]) => route);
}

/**
 * Reads the pages this check counts.
 * @param app - Docs app directory.
 * @returns Page source by route.
 */
export async function countedPages(app: string): Promise<Map<string, string>> {
  const pages = new Map<string, string>();
  for (const file of await contentFiles(resolve(app, "content"))) {
    const path = relative(app, file).split(sep).join("/");
    if (!/\.mdx?$/u.test(path) || path.split("/").some((part) => part.startsWith("_"))) continue;
    if (/^content\/(?:docs\/(?:api|errors)|blog)\//u.test(path)) continue;
    pages.set(pageUrl(path), readFileSync(file, "utf8"));
  }
  return pages;
}

if (import.meta.main) {
  const pages = await countedPages(resolve(import.meta.dir, ".."));
  const found = deadEnds(pages, readingOrder(documentationSidebar));
  console.log(
    `${found.length} of ${pages.size} pages have neither a next link nor a Related section.`,
  );
  if (found.length > 0) {
    console.error(found.join("\n"));
    process.exit(1);
  }
}
