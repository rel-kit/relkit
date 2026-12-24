/**
 * Reads the `providers` key of `defineApp` in its two forms (design D24). The category form groups
 * entries under `ai`, `jobs`, `email` and `push`, each holding the adapters of one capability; the earlier
 * flat form keys adapters directly, a key whose value is an adapter being an entry whatever its
 * name. Both give the same list of entries, each with its key, so the entry normalization names
 * profiles and variable prefixes by the entry's key alone and never by the category. A wrong
 * category, an unknown category and the two forms in one object fail with
 * `RELKIT_PROVIDER_CATEGORY`, which `relkit check` reports from the thrown message.
 */
import { PROVIDER_CATEGORIES } from "../contracts/provider-categories.js";
import type { ProviderCategoryName } from "./app-provider-categories.types.js";

export type { ProviderCategoryName } from "./app-provider-categories.types.js";
export { PROVIDER_CATEGORIES };

const CATEGORY = "RELKIT_PROVIDER_CATEGORY";

/** One authored entry of `providers`, located for messages. */
export interface ProviderEntrySource {
  /** Where the entry is written, such as `providers.email.marketing` or `providers.email`. */
  readonly where: string;
  /** The entry's key: its profile name and its variable prefix. */
  readonly key: string;
  /** The authored adapter or source, checked by the entry normalization. */
  readonly entry: unknown;
  /** The category that holds it; absent in the flat form. */
  readonly category?: ProviderCategoryName;
}

/**
 * Lists the entries of `providers`, from either form, sorted by key within each category.
 * @param providers - The authored `providers` object.
 * @returns The located entries.
 * @throws TypeError coded `RELKIT_PROVIDER_CATEGORY` for an unknown category or both forms together.
 */
export function providerEntries(
  providers: Readonly<Record<string, unknown>>,
): readonly ProviderEntrySource[] {
  const keys = Object.keys(providers).sort((left, right) => left.localeCompare(right));
  // An object without a `kind` is a category; anything else is an entry (an adapter, or a value the
  // entry normalization rejects with its own message).
  const grouped = keys.filter((key) => isCategoryObject(providers[key]));
  const flat = keys.filter((key) => !isCategoryObject(providers[key]));
  if (flat.length > 0 && grouped.length > 0)
    throw new TypeError(
      `${CATEGORY}: providers mixes two forms: ${flat[0]} is an entry and ${grouped[0]} is a category. Put every entry in its category: providers: { ai: { … }, jobs: { … }, email: { … }, push: { … } }.`,
    );
  if (grouped.length === 0)
    return flat.map((key) => ({ where: `providers.${key}`, key, entry: providers[key] }));
  return grouped.flatMap((key) => categoryEntries(key, providers));
}

/**
 * Names the category that holds a capability's adapters, for messages.
 * @param capability - An adapter's capability, such as `job`.
 * @returns The category, such as `jobs`, or undefined when no category holds it.
 */
export function categoryOf(capability: string): ProviderCategoryName | undefined {
  return (Object.keys(PROVIDER_CATEGORIES) as ProviderCategoryName[]).find(
    (category) => PROVIDER_CATEGORIES[category] === capability,
  );
}

/**
 * Rejects an adapter written in a category that does not hold its capability.
 * @param source - The located entry.
 * @param capability - The adapter's own capability.
 * @throws TypeError coded `RELKIT_PROVIDER_CATEGORY` naming the category it belongs in.
 */
export function assertCategory(source: ProviderEntrySource, capability: string): void {
  if (source.category === undefined || PROVIDER_CATEGORIES[source.category] === capability) return;
  const home = categoryOf(capability);
  throw new TypeError(
    home === undefined
      ? `${CATEGORY}: ${source.where} serves ${capability}, which no category of providers holds.`
      : `${CATEGORY}: ${source.where} serves ${capability}; it goes in providers.${home}.`,
  );
}

/**
 * Lists the entries of one category.
 * @param category - The category key as written.
 * @param providers - The authored `providers` object.
 * @returns The category's entries, sorted by key.
 * @throws TypeError coded `RELKIT_PROVIDER_CATEGORY` when the key is not a category.
 */
function categoryEntries(
  category: string,
  providers: Readonly<Record<string, unknown>>,
): readonly ProviderEntrySource[] {
  const map = providers[category];
  if (!isCategoryName(category) || !isRecord(map))
    throw new TypeError(
      `${CATEGORY}: providers.${category} is not a category. The categories are ai, jobs, email and push.`,
    );
  return Object.keys(map)
    .sort((left, right) => left.localeCompare(right))
    .map((key) => ({ where: `providers.${category}.${key}`, key, entry: map[key], category }));
}

function isCategoryName(key: string): key is ProviderCategoryName {
  return Object.hasOwn(PROVIDER_CATEGORIES, key);
}

function isCategoryObject(value: unknown): boolean {
  return isRecord(value) && typeof value.kind !== "string";
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
