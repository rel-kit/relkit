/**
 * Splits composed package references into one index per subpath and one page per public symbol.
 * Only declarations reachable from a package's export map get a page; class members stay on their
 * parent's page, and a declaration exported from several subpaths gets one page.
 */
import { apiEntries, entryKey, type ApiEntry } from "./api-entries.js";
import { keys, symbolSlug, type Owned } from "./api-naming.js";
import { renderReference, type SplitReference } from "./api-render.js";
import { formatSignatures } from "./api-signatures.js";
import { signatureSources } from "./api-symbol-page.js";
import { apiPackageDefinitions } from "./documentation-catalog.js";
import { missingContracts } from "./public-api-contracts.js";
import type { PublicImport, SymbolContract } from "./public-api.types.js";

export type { SplitReference } from "./api-render.js";

/** Splits every composed reference and fails when a public symbol has no page.
 * @param pages - Composed reference per subpath slug. @param inventory - Export-map inventory.
 * @param errors - Error codes that have a page. @returns Files and the dropped internal names. */
export async function splitReference(
  pages: ReadonlyMap<string, string>,
  inventory: readonly PublicImport[],
  errors: ReadonlySet<string>,
  reserved: ReadonlySet<string> = new Set(),
): Promise<SplitReference> {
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
  const formatted = await formatSignatures(
    [...owned.values()].flatMap(({ entry }) => signatureSources(entry)),
  );
  return renderReference(pages, entries, owned, inventory, errors, reserved, formatted);
}
