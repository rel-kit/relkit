/**
 * Turns a test's `replace` option, keyed as the application's configuration is (design D16), into
 * the capability and profile replacements the provider registry reads. An entry's key names its
 * profile for every capability it serves, so a replacement of `cache.default` replaces each of the
 * entry's bindings the application uses. The entries come from the descriptor `defineApp` returns:
 * category entries are recorded under `providers.<category>`, flat ones under `providers`.
 */
import { PROVIDER_CATEGORIES } from "relkit/contracts";
import type { GraphNode } from "relkit/graph";
import type { TestProviderReplacements } from "./provider-replacements.types.js";
import type { TestEntryTarget, TestReplacements } from "./application-entry-replacements.types.js";

export type {
  TestEntryFakes,
  TestEntryTarget,
  TestReplacements,
} from "./application-entry-replacements.types.js";

type Entries = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;

const STORES = ["database", "cache", "storage"] as const;
const CAPABILITY_OF_CATEGORY: Readonly<Record<string, string>> = PROVIDER_CATEGORIES;

/**
 * Reads the entries a `defineApp` descriptor records.
 * @param app - The application passed to the test harness.
 * @returns The capabilities of each entry, by group and key; empty for a plain object.
 */
export function applicationEntries(app: object): Entries {
  const entries = (app as { readonly entries?: Entries }).entries;
  return entries !== null && typeof entries === "object" ? entries : {};
}

/**
 * Lists every entry of the application with where it is written.
 * @param entries - The descriptor's entries.
 * @returns One target per entry.
 */
export function entryTargets(entries: Entries): readonly TestEntryTarget[] {
  return Object.entries(entries).flatMap(([group, map]) =>
    Object.entries(map).map(([key, capabilities]) => ({
      path: `${group}.${key}`,
      group,
      key,
      capabilities,
    })),
  );
}

/**
 * Converts `replace` into capability and profile replacements for the bindings the graph has.
 * @param entries - The descriptor's entries.
 * @param replace - The test's replacements by configuration key and entry.
 * @param nodes - The compiled graph nodes; only bound capabilities are replaced.
 * @returns The replacements by capability and profile.
 * @throws TypeError naming the path of a replacement that addresses no entry.
 */
export function entryReplacements(
  entries: Entries,
  replace: TestReplacements | undefined,
  nodes: readonly GraphNode[],
): TestProviderReplacements {
  if (replace === undefined) return {};
  const bound = new Set(
    nodes.flatMap((node) =>
      node.kind === "provider" ? [`${node.capability}/${node.profile}`] : [],
    ),
  );
  const result: Record<string, Record<string, object>> = {};
  for (const [target, value] of replacementTargets(entries, replace))
    for (const capability of target.capabilities)
      if (bound.has(`${capability}/${target.key}`)) (result[capability] ??= {})[target.key] = value;
  return result as TestProviderReplacements;
}

/**
 * Pairs each replacement with the entry it addresses.
 * @param entries - The descriptor's entries.
 * @param replace - The test's replacements.
 * @returns Entry and value pairs.
 */
function replacementTargets(
  entries: Entries,
  replace: TestReplacements,
): readonly (readonly [TestEntryTarget, object])[] {
  if (!isRecord(replace)) throw new TypeError("replace must be an object keyed like defineApp.");
  const found: (readonly [TestEntryTarget, object])[] = [];
  for (const [key, map] of Object.entries(replace)) {
    if (map === undefined) continue;
    if (!isRecord(map) || ![...STORES, "providers"].includes(key))
      throw new TypeError(
        `replace.${key} is not a key of defineApp; use ${STORES.join(", ")} or providers.`,
      );
    for (const [name, value] of Object.entries(map))
      found.push(
        ...(key === "providers"
          ? providerTargets(entries, name, value)
          : [
              [
                target(entries, key, name, `replace.${key}.${name}`),
                fake(value, `${key}.${name}`),
              ] as const,
            ]),
      );
  }
  return found;
}

/**
 * Resolves one key of `replace.providers`: a category of entries, or a flat entry.
 * @param entries - The descriptor's entries.
 * @param name - The key under `replace.providers`.
 * @param value - Its value: entries by name for a category, else the replacement.
 * @returns Entry and value pairs.
 */
function providerTargets(
  entries: Entries,
  name: string,
  value: unknown,
): readonly (readonly [TestEntryTarget, object])[] {
  const category = Object.hasOwn(PROVIDER_CATEGORIES, name);
  if (
    entries.providers?.[name] !== undefined &&
    entries[`providers.${name}`] === undefined &&
    !(category && flatCategory(entries, name, value))
  )
    return [[target(entries, "providers", name, `replace.providers.${name}`), fake(value, name)]];
  if (!category || !isRecord(value))
    throw new TypeError(`replace.providers.${name} names no entry of providers.`);
  // A category also reaches the entries of an application that still keeps the flat map, so a
  // test migrated before its configuration keeps working.
  const group = entries[`providers.${name}`] === undefined ? "providers" : `providers.${name}`;
  return Object.entries(value).map(([entry, replacement]) => [
    target(entries, group, entry, `replace.providers.${name}.${entry}`),
    fake(replacement, `providers.${name}.${entry}`),
  ]);
}

/**
 * Tells whether a category key of `replace.providers` addresses the entries of a flat map, as in
 * `{ email: { email: fake } }` for `providers: { email: resend() }`: every key of the value names
 * a flat entry that serves the category's capability.
 * @param entries - The descriptor's entries.
 * @param name - The category.
 * @param value - The value written under it.
 * @returns True when the value reads as entries of that category.
 */
function flatCategory(entries: Entries, name: string, value: unknown): boolean {
  if (!isRecord(value)) return false;
  const keys = Object.keys(value);
  const capability = CAPABILITY_OF_CATEGORY[name];
  return (
    keys.length > 0 &&
    keys.every((key) => capability !== undefined && entries.providers?.[key]?.includes(capability))
  );
}

/**
 * Finds the entry a replacement addresses.
 * @param entries - The descriptor's entries.
 * @param group - The entries group.
 * @param key - The entry's key.
 * @param path - Where the replacement is written, for the error.
 * @returns The entry.
 * @throws TypeError when the application has no such entry.
 */
function target(entries: Entries, group: string, key: string, path: string): TestEntryTarget {
  const capabilities = entries[group]?.[key];
  if (capabilities === undefined)
    throw new TypeError(`${path} names no entry; the application has no ${group}.${key}.`);
  return { path: `${group}.${key}`, group, key, capabilities };
}

function fake(value: unknown, label: string): object {
  if (value === null || typeof value !== "object")
    throw new TypeError(`The replacement of ${label} must be an object.`);
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
