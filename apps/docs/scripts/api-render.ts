/** Renders the index and symbol pages of the split reference once every public symbol has an owner. */
import { authoringNames } from "./api-related.js";
import { entryDescription, entryKey, summaryLine, type ApiEntry } from "./api-entries.js";
import { renderIndexPage, type IndexRow } from "./api-index-page.js";
import { keys, pageTitles, type Owned } from "./api-naming.js";
import { renderSymbolPage } from "./api-symbol-page.js";
import { apiPackageDefinitions } from "./documentation-catalog.js";
import type { PublicImport } from "./public-api.types.js";

/** The split reference: files by content path, and what was left out as internal. */
export interface SplitReference {
  readonly files: ReadonlyMap<string, string>;
  /** Entry names per subpath that no export map reaches. */
  readonly dropped: ReadonlyMap<string, readonly string[]>;
}

/** Renders the index and symbol pages once every public symbol has an owner. */
export function renderReference(
  pages: ReadonlyMap<string, string>,
  entries: ReadonlyMap<string, ApiEntry[]>,
  owned: ReadonlyMap<string, Owned>,
  inventory: readonly PublicImport[],
  errors: ReadonlySet<string>,
  reserved: ReadonlySet<string>,
  formatted: ReadonlyMap<string, string>,
): SplitReference {
  const files = new Map<string, string>();
  const dropped = new Map<string, string[]>();
  const importsOf = new Map<string, string[]>();
  const usages = new Map<string, string>();
  const summaries = new Map<string, string>();
  for (const entry of inventory.filter(({ internal }) => !internal))
    for (const symbol of entry.symbols) {
      const key = keys(entry, symbol).find((candidate) => owned.has(candidate))!;
      const alias = symbol.name === owned.get(key)!.entry.name ? "" : ` as \`${symbol.name}\``;
      importsOf.set(key, [
        ...new Set([...(importsOf.get(key) ?? []), `\`${entry.specifier}\`${alias}`]),
      ]);
      if (symbol.exampleSource) usages.set(key, symbol.exampleSource);
      if (!summaries.has(key)) summaries.set(key, summaryLine(symbol.description));
    }
  const title = pageTitles(owned, reserved);
  for (const [key, { slug, entry, href }] of owned) {
    const packageName = apiPackageDefinitions.find((item) => item.slug === slug)!.packageName;
    files.set(
      `docs/api/${href.slice("/docs/api/".length)}.mdx`,
      renderSymbolPage({
        entry,
        title: title(slug, entry),
        summary: summaryLine(entryDescription(entry)) || summaries.get(key) || "",
        imports: importsOf.get(key) ?? [`\`${packageName}\``],
        index: `/docs/api/${slug}`,
        usage: usages.get(key)?.replace(/#.*$/u, ""),
        errors,
        formatted,
      }),
    );
  }
  for (const definition of apiPackageDefinitions) {
    const { slug, packageName } = definition;
    const own = inventory.filter((entry) => !entry.internal && entry.packageName === packageName);
    const rows = new Map<string, IndexRow & { key: string }>();
    for (const entry of own)
      for (const symbol of entry.symbols) {
        const key = keys(entry, symbol).find((candidate) => owned.has(candidate))!;
        const id = `${symbol.name}:${key}`;
        const known = rows.get(id);
        if (known) {
          rows.set(id, { ...known, imports: [...known.imports, entry.specifier] });
          continue;
        }
        const target = owned.get(key)!;
        const anchors = entries
          .get(slug)!
          .filter(
            // Its own entry, or a same-named entry (a re-export stub) that no other page documents.
            (item) =>
              entryKey(item) === key ||
              (item.name === symbol.name && !owned.has(entryKey(item) ?? "")),
          )
          .map(({ anchor }) => anchor);
        rows.set(id, {
          key,
          name: symbol.name,
          href: target.href,
          summary: summaryLine(entryDescription(target.entry)) || summaries.get(key) || "",
          imports: [entry.specifier],
          anchors: [...new Set(anchors)],
        });
      }
    const used = new Set<string>();
    for (const [id, row] of rows) {
      const anchors = row.anchors.filter((anchor) => !used.has(anchor));
      for (const anchor of anchors) used.add(anchor);
      rows.set(id, { ...row, anchors });
    }
    const curated = authoringNames(slug);
    const rank = (name: string) =>
      curated.includes(name) ? curated.indexOf(name) : curated.length;
    const ordered = [...rows.values()].sort(
      (a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name),
    );
    const names = new Set(ordered.map(({ name }) => name));
    const internal = entries
      .get(slug)!
      .filter((item) => !owned.has(entryKey(item) ?? "") && !names.has(item.name));
    dropped.set(slug, [...new Set(internal.map(({ name }) => name))]);
    const labs = /^labs: true$/mu.test((pages.get(slug) ?? "").split("\n---\n")[0]!);
    files.set(
      `docs/api/${slug}.mdx`,
      renderIndexPage({
        definition,
        paths: own.map(({ specifier, symbols }) => ({ specifier, count: symbols.length })),
        rows: ordered,
        labs,
      }),
    );
  }
  return { files, dropped };
}
