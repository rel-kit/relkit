/** Names the symbol pages of the split reference: join keys, file slugs and unique titles. */
import { basename } from "node:path";
import type { ApiEntry } from "./api-entries.js";
import { apiPackageDefinitions } from "./documentation-catalog.js";
import type { PublicImport, PublicSymbol } from "./public-api.types.js";

/** A symbol page, keyed by declaration. */
export interface Owned {
  readonly slug: string;
  readonly entry: ApiEntry;
  readonly href: string;
}

/** Keys that may join an export to an entry, in the order `symbolContract` tries them. */
export function keys(entry: PublicImport, symbol: PublicSymbol): string[] {
  return [`${symbol.source}:${symbol.original}`, `${entry.source}:${symbol.name}`];
}

/** A file-name slug for a symbol, unique within its subpath. */
export function symbolSlug(name: string, taken: Set<string>): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9_]+/gu, "-")
      .replace(/^-|-$/gu, "") || "symbol";
  let slug = base === "index" ? "index-export" : base;
  for (let suffix = 2; taken.has(slug); suffix += 1) slug = `${base}-${suffix}`;
  taken.add(slug);
  return slug;
}

/** Names each symbol page uniquely: the symbol, then its package, then its declaration file.
 * @param owned - Symbol pages. @param reserved - Titles authored pages use.
 * @returns The title of a page by subpath and entry. */
export function pageTitles(
  owned: ReadonlyMap<string, Owned>,
  reserved: ReadonlySet<string>,
): (slug: string, entry: ApiEntry) => string {
  const packageOf = (slug: string) =>
    apiPackageDefinitions.find((item) => item.slug === slug)!.packageName;
  const candidates = (slug: string, entry: ApiEntry) => [
    entry.name,
    `${entry.name} (${packageOf(slug)})`,
    `${entry.name} (${packageOf(slug)}, ${basename(entry.source ?? "")})`,
  ];
  const counts = new Map<string, number>();
  for (const { slug, entry } of owned.values())
    for (const candidate of candidates(slug, entry))
      counts.set(candidate, (counts.get(candidate) ?? 0) + 1);
  return (slug, entry) => {
    const all = candidates(slug, entry);
    return all.find((item) => counts.get(item) === 1 && !reserved.has(item)) ?? all.at(-1)!;
  };
}
