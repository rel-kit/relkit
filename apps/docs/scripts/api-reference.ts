/**
 * Splits composed package references into one index per subpath and one page per public symbol.
 * Only declarations reachable from a package's export map get a page; class members stay on their
 * parent's page, and a declaration exported from several subpaths gets one page.
 */
import { basename } from "node:path";
import { authoringNames } from "./api-related.js";
import {
  apiEntries,
  entryDescription,
  entryKey,
  summaryLine,
  type ApiEntry,
} from "./api-entries.js";
import { renderIndexPage, type IndexRow } from "./api-index-page.js";
import { renderSymbolPage } from "./api-symbol-page.js";
import { apiPackageDefinitions } from "./documentation-catalog.js";
import { missingContracts } from "./public-api-contracts.js";
import type { PublicImport, PublicSymbol, SymbolContract } from "./public-api.types.js";

/** A symbol page, keyed by declaration. */
interface Owned {
  readonly slug: string;
  readonly entry: ApiEntry;
  readonly href: string;
}

/** The split reference: files by content path, and what was left out as internal. */
export interface SplitReference {
  readonly files: ReadonlyMap<string, string>;
  /** Entry names per subpath that no export map reaches. */
  readonly dropped: ReadonlyMap<string, readonly string[]>;
}

/** Keys that may join an export to an entry, in the order `symbolContract` tries them. */
function keys(entry: PublicImport, symbol: PublicSymbol): string[] {
  return [`${symbol.source}:${symbol.original}`, `${entry.source}:${symbol.name}`];
}

/** A file-name slug for a symbol, unique within its subpath. */
function symbolSlug(name: string, taken: Set<string>): string {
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
function pageTitles(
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

/** Splits every composed reference and fails when a public symbol has no page.
 * @param pages - Composed reference per subpath slug. @param inventory - Export-map inventory.
 * @param errors - Error codes that have a page. @returns Files and the dropped internal names. */
export function splitReference(
  pages: ReadonlyMap<string, string>,
  inventory: readonly PublicImport[],
  errors: ReadonlySet<string>,
  reserved: ReadonlySet<string> = new Set(),
): SplitReference {
  const entries = new Map<string, ApiEntry[]>(
    apiPackageDefinitions.map(({ slug }) => [slug, apiEntries(pages.get(slug) ?? "")]),
  );
  const imports = (packageName: string) =>
    inventory.filter((entry) => !entry.internal && entry.packageName === packageName);
  const byKey = (slug: string) => {
    const found = new Map<string, ApiEntry>();
    for (const entry of entries.get(slug)!) {
      const key = entryKey(entry);
      if (key === undefined) continue;
      const known = found.get(key);
      if (!known || (!known.body.includes("**Example**") && entry.body.includes("**Example**")))
        found.set(key, entry);
    }
    return found;
  };
  const keyed = new Map<string, Map<string, ApiEntry>>(
    apiPackageDefinitions.map(({ slug }) => [slug, byKey(slug)]),
  );
  const owned = new Map<string, Owned>();
  const taken = new Map<string, Set<string>>(
    apiPackageDefinitions.map(({ slug }) => [slug, new Set<string>()]),
  );
  const own = (slug: string, key: string) => {
    const entry = keyed.get(slug)!.get(key)!;
    owned.set(key, {
      slug,
      entry,
      href: `/docs/api/${slug}/${symbolSlug(entry.name, taken.get(slug)!)}`,
    });
  };
  // A subpath that exports a declaration and documents it owns its page; otherwise the first
  // subpath in catalog order that documents it does.
  for (const { slug, packageName } of apiPackageDefinitions)
    for (const entry of imports(packageName))
      for (const symbol of entry.symbols) {
        const key = keys(entry, symbol).find((candidate) => keyed.get(slug)!.has(candidate));
        if (key && !owned.has(key)) own(slug, key);
      }
  for (const entry of inventory.filter(({ internal }) => !internal))
    for (const symbol of entry.symbols)
      if (!keys(entry, symbol).some((key) => owned.has(key)))
        for (const key of keys(entry, symbol)) {
          const slug = apiPackageDefinitions.find((item) => keyed.get(item.slug)!.has(key))?.slug;
          if (slug) {
            own(slug, key);
            break;
          }
        }
  const contracts = new Map<string, SymbolContract>(
    [...owned].map(([key, { href, entry }]) => [
      key,
      { href, example: entry.body.includes("**Example**") },
    ]),
  );
  const missing = missingContracts(inventory, contracts);
  if (missing.length) throw new Error(`Public API without a symbol page:\n${missing.join("\n")}`);
  return render(pages, entries, owned, inventory, errors, reserved);
}

/** Renders the index and symbol pages once every public symbol has an owner. */
function render(
  pages: ReadonlyMap<string, string>,
  entries: ReadonlyMap<string, ApiEntry[]>,
  owned: ReadonlyMap<string, Owned>,
  inventory: readonly PublicImport[],
  errors: ReadonlySet<string>,
  reserved: ReadonlySet<string>,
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
