/**
 * `RELKIT_DEPRECATED_PROVIDER_MAP` (design D24): the application writes `providers` as the earlier
 * flat map of adapters instead of grouping them by category. Read from the evaluated application:
 * its `entries` record flat entries under `providers` and category entries under
 * `providers.<category>`, with the capabilities of each, so the warning can show the category form
 * of the same entries. Reported once by `relkit check`, at the application's
 * definition and at the level of `check.deprecated`; the running application prints nothing.
 */
import { PROVIDER_CATEGORIES, PROVIDER_CATEGORY_OF_CAPABILITY as CATEGORY } from "relkit/contracts";
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import type { ExtractedDescriptor } from "./discovery/extract.js";

export const DEPRECATED_PROVIDER_MAP = "RELKIT_DEPRECATED_PROVIDER_MAP";
const GUIDE = "https://relkit.dev/guides/upgrade/relkit-1-3#provider-categories";

/**
 * Reports an application whose `providers` is a flat map.
 * @param extracted - Extracted descriptors of the application.
 * @returns One warning at the application's definition, or nothing.
 */
export function providerMapDiagnostics(
  extracted: readonly ExtractedDescriptor[],
): readonly Diagnostic[] {
  return extracted.flatMap((entry) => {
    if (entry.descriptor.kind !== "app") return [];
    const metadata = entry.descriptor.metadata as
      | {
          readonly entries?: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
        }
      | undefined;
    const flat = metadata?.entries?.providers;
    if (flat === undefined || Object.keys(flat).length === 0) return [];
    return [
      createDiagnostic({
        code: DEPRECATED_PROVIDER_MAP,
        severity: "warning",
        message: `providers is a flat map. Group its entries by category, keeping each key: ${categoryForm(flat)}.`,
        location: { file: entry.source.file, line: entry.source.line, column: entry.source.column },
        suggestion: `Run relkit migrate: rule provider-categories moves each entry into its category. See ${GUIDE}.`,
      }),
    ];
  });
}

/**
 * Writes the category form of flat entries, such as `providers: { jobs: { default: … } }`.
 * @param entries - The capabilities of each flat entry, by key.
 * @returns The `providers` object in the category form, with `…` for each adapter.
 */
function categoryForm(entries: Readonly<Record<string, readonly string[]>>): string {
  const groups = new Map<string, string[]>();
  for (const [key, capabilities] of Object.entries(entries)) {
    const category = capabilities.map((capability) => CATEGORY[capability]).find(Boolean);
    if (category !== undefined) groups.set(category, [...(groups.get(category) ?? []), key]);
  }
  const written = Object.keys(PROVIDER_CATEGORIES)
    .filter((category) => groups.has(category))
    .map((category) => {
      const keys = groups.get(category) ?? [];
      return `${category}: { ${keys.map((key) => `${propertyKey(key)}: …`).join(", ")} }`;
    });
  return `providers: { ${written.join(", ")} }`;
}

function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
}
