/**
 * Turns the `database`, `cache`, `storage` and `providers` entries of `defineApp` into the
 * capability profiles the graph and the provider runtimes use, with the entry key as the profile
 * name. An adapter serves its own capability and each of its roles; a connection field that no
 * option gives reads a variable named from the key. The selection rule becomes `defaults`.
 * `providers` is read in either of its forms (`app-provider-categories.ts`); an entry of a category
 * is keyed by its own key, so both forms give the same profiles and `entries`.
 */
import { createBindingValueRef } from "../provider/binding-values.js";
import { normalizeProviderProfiles } from "../provider/profile-normalization.js";
import { defineProviderCapability } from "../provider/protocol-builders.js";
import type {
  NormalizedProviderProfiles,
  ProviderAdapter,
  ProviderConnectionValues,
  ProviderSourceInput,
} from "../provider/index.js";
import {
  entryKeyConflicts,
  jobEntryConflicts,
  sharedVariableConflicts,
} from "./app-entry-checks.js";
import {
  assertCategory,
  PROVIDER_CATEGORIES,
  providerEntries,
  type ProviderEntrySource,
} from "./app-provider-categories.js";
import {
  APP_ENTRY_STORES,
  REMOVED_APP_KEYS,
  STORE_CAPABILITIES,
  upperSnake,
  type AppEntryStore,
  type NormalizedAppEntries,
} from "./app-entry-stores.js";

type Profiles = Record<string, Record<string, ProviderSourceInput>>;

/**
 * Rejects a removed key with the key that replaces it.
 * @param options - Authored `defineApp` options.
 * @throws TypeError naming the replacement.
 */
export function assertNoRemovedAppKeys(options: Readonly<Record<string, unknown>>): void {
  for (const [key, message] of Object.entries(REMOVED_APP_KEYS))
    if (Object.hasOwn(options, key))
      throw new TypeError(`"${key}" is not a defineApp key. ${message}`);
}

/**
 * Normalizes the four entry keys into capability profiles and default selections.
 * @param options - Authored `defineApp` options.
 * @returns Profiles by capability, the database profiles and the selected defaults.
 * @throws TypeError for a bare connection, a removed source, a misplaced adapter or a conflict.
 */
export function normalizeAppEntries(
  options: Readonly<Record<string, unknown>>,
): NormalizedAppEntries {
  const profiles: Profiles = {};
  const entries: Record<string, Record<string, readonly string[]>> = {};
  for (const store of APP_ENTRY_STORES) {
    const map = options[store];
    if (map === undefined) continue;
    if (!isRecord(map) || typeof map.kind === "string")
      throw new TypeError(
        `${store} takes named entries: write ${store}: { default: ${example(store)} }.`,
      );
    entryKeyConflicts(store, Object.keys(map));
    const sources = storeEntries(store, map);
    if (store === "providers") sharedVariableConflicts(sources);
    for (const source of sources) {
      const roles = entryRoles(store, source);
      // An entry of a category is recorded under `providers.<category>`, so the record keeps the
      // form `providers` was written in (`relkit check` reports the flat one); profiles are keyed
      // by the entry's own key either way.
      const group = source.category === undefined ? store : `${store}.${source.category}`;
      (entries[group] ??= {})[source.key] = roles.map(([capability]) => capability);
      for (const [capability, adapter] of roles)
        (profiles[capability] ??= {})[source.key] = adapter;
    }
  }
  jobEntryConflicts(entries);
  const normalized: Partial<Record<string, NormalizedProviderProfiles>> = {};
  for (const [capability, map] of Object.entries(profiles))
    normalized[capability] = normalizeProviderProfiles(defineProviderCapability(capability), map);
  return { profiles: normalized, entries, defaults: selectDefaults(entries) };
}

/**
 * Lists the entries of one store, located for messages; `providers` in either of its forms.
 * @param store - The `defineApp` key.
 * @param map - Its authored entries.
 * @returns The entries, sorted by key.
 */
function storeEntries(
  store: AppEntryStore,
  map: Readonly<Record<string, unknown>>,
): readonly ProviderEntrySource[] {
  if (store === "providers") return providerEntries(map);
  return Object.keys(map)
    .sort((left, right) => left.localeCompare(right))
    .map((key) => ({ where: `${store}.${key}`, key, entry: map[key] }));
}

/**
 * Splits one entry into a source per capability it serves.
 * @param store - The `defineApp` key holding the entry.
 * @param source - The entry, its key (which names its profile and prefixes its variables) and
 * where it is written.
 * @returns Capability and source pairs, the adapter's own capability first.
 */
function entryRoles(
  store: AppEntryStore,
  source: ProviderEntrySource,
): readonly (readonly [string, ProviderSourceInput])[] {
  const { where, key, entry } = source;
  if (!isRecord(entry))
    throw new TypeError(`${where} must be a connection, such as ${example(store)}.`);
  if (entry.kind === "provider-local-source")
    throw new TypeError(
      `${where}: docker() is removed. Write ${where}: ${example(store)}, then run \`relkit docker\` and \`docker compose up -d\`.`,
    );
  if (entry.kind !== "provider-adapter")
    throw new TypeError(`${where} must be a connection, such as ${example(store)}.`);
  const adapter = entry as unknown as ProviderAdapter;
  if (adapter.integration.integrationId === "local")
    throw new TypeError(
      `${where}: local providers are removed. Use ${example(store)}, and \`relkit docker\` for development services.`,
    );
  const capability = adapter.capability.id;
  assertCategory(source, capability);
  if (!STORE_CAPABILITIES[store].includes(capability))
    throw new TypeError(
      `${where} is a ${capability} connection; ${capability} connections go in ${storeOf(capability)}.`,
    );
  const connection = withVariables(key, adapter);
  const { roles = [], variables: _variables, ...base } = adapter;
  const own = { ...base, connection } as ProviderAdapter;
  return [
    [capability, own],
    ...roles.map(
      (role) =>
        [
          role.capability.id,
          {
            ...own,
            capability: role.capability,
            adapterId: role.adapterId,
            behavior: role.behavior,
            features: role.features,
          } as ProviderAdapter,
        ] as const,
    ),
  ];
}

/**
 * Adds a variable reference for each connection field that no option gives. This is the one place
 * an adapter learns its entry's key, for every store and `providers` alike: the entry `default`
 * reads the plain names; another key reads `<KEY>_<NAME>`, then the plain name, so an application
 * that set only the plain name still finds it.
 * @param key - The entry key.
 * @param adapter - The authored adapter.
 * @returns The connection values with the variable references added.
 */
function withVariables(key: string, adapter: ProviderAdapter): ProviderConnectionValues {
  const connection: Record<string, ProviderConnectionValues[string]> = { ...adapter.connection };
  for (const [field, variable] of Object.entries(adapter.variables ?? {})) {
    if (Object.hasOwn(connection, field)) continue;
    connection[field] =
      key === "default"
        ? createBindingValueRef(variable.name, variable.type)
        : createBindingValueRef(
            `${upperSnake(key)}_${variable.name}`,
            variable.type,
            variable.name,
          );
  }
  return connection;
}

/**
 * Applies the selection rule to every capability: the entry `default`, else the only entry. Jobs
 * take a job service of `providers` before a database entry.
 * @param entries - The capabilities each entry serves, by store and key.
 * @returns The selected profile per capability; absent where no choice is possible.
 */
function selectDefaults(
  entries: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>,
): Readonly<Record<string, string>> {
  const named = (capability: string, stores: readonly string[]) =>
    stores.flatMap(entryGroups).flatMap((store) =>
      Object.entries(entries[store] ?? {})
        .filter(([, capabilities]) => capabilities.includes(capability))
        .map(([key]) => key),
    );
  const pick = (names: readonly string[]) =>
    names.includes("default") ? "default" : names.length === 1 ? names[0] : undefined;
  const result: Record<string, string> = {};
  for (const capability of [
    "bucket",
    "cache",
    "database",
    "event",
    "model",
    "realtime",
    "agent-state",
    "email",
    "push",
  ]) {
    const selected = pick(named(capability, APP_ENTRY_STORES));
    if (selected !== undefined) result[capability] = selected;
  }
  const services = named("job", ["providers"]);
  const job = services.length > 0 ? pick(services) : pick(named("job", ["database"]));
  if (job !== undefined) result.job = job;
  return result;
}

/**
 * Names the groups of `entries` a store's entries are recorded under: the store itself, and for
 * `providers` each of its categories too.
 * @param store - A `defineApp` key.
 * @returns The group names.
 */
export function entryGroups(store: string): readonly string[] {
  if (store !== "providers") return [store];
  return [store, ...Object.keys(PROVIDER_CATEGORIES).map((category) => `${store}.${category}`)];
}

function example(store: AppEntryStore): string {
  return { database: "postgres()", cache: "redis()", storage: "s3()", providers: "inngest()" }[
    store
  ];
}

function storeOf(capability: string): string {
  return (
    APP_ENTRY_STORES.find((store) => STORE_CAPABILITIES[store].includes(capability)) ?? "providers"
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
