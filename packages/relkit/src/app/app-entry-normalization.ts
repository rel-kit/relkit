/**
 * Turns the `database`, `cache`, `storage` and `providers` entries of `defineApp` into the
 * capability profiles the graph and the provider runtimes use, with the entry key as the profile
 * name. An adapter serves its own capability and each of its roles; a connection field that no
 * option gives reads a variable named from the key. The selection rule becomes `defaults`.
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
    entries[store] = {};
    for (const [key, entry] of Object.entries(map).sort(([left], [right]) =>
      left.localeCompare(right),
    )) {
      const roles = entryRoles(store, key, entry);
      entries[store][key] = roles.map(([capability]) => capability);
      for (const [capability, source] of roles) (profiles[capability] ??= {})[key] = source;
    }
  }
  sharedVariableConflicts(options.providers);
  jobEntryConflicts(entries);
  const normalized: Partial<Record<string, NormalizedProviderProfiles>> = {};
  for (const [capability, map] of Object.entries(profiles))
    normalized[capability] = normalizeProviderProfiles(defineProviderCapability(capability), map);
  return { profiles: normalized, entries, defaults: selectDefaults(entries) };
}

/**
 * Splits one entry into a source per capability it serves.
 * @param store - The `defineApp` key holding the entry.
 * @param key - The entry key, which names its profile and prefixes its variables.
 * @param entry - The authored adapter or source.
 * @returns Capability and source pairs, the adapter's own capability first.
 */
function entryRoles(
  store: AppEntryStore,
  key: string,
  entry: unknown,
): readonly (readonly [string, ProviderSourceInput])[] {
  const where = `${store}.${key}`;
  if (!isRecord(entry))
    throw new TypeError(`${where} must be a connection, such as ${example(store)}.`);
  if (entry.kind === "provider-local-source")
    throw new TypeError(
      `${where}: docker() is removed. Write ${store}: { ${key}: ${example(store)} }, then run \`relkit docker\` and \`docker compose up -d\`.`,
    );
  const adapter = (entry.kind === "provider-adapter" ? entry : entry.adapter) as ProviderAdapter;
  if (!isRecord(adapter) || adapter.kind !== "provider-adapter")
    throw new TypeError(`${where} must be a connection, such as ${example(store)}.`);
  if (adapter.integration.integrationId === "local")
    throw new TypeError(
      `${where}: local providers are removed. Use ${example(store)}, and \`relkit docker\` for development services.`,
    );
  const capability = adapter.capability.id;
  if (!STORE_CAPABILITIES[store].includes(capability))
    throw new TypeError(
      `${where} is a ${capability} connection; ${capability} connections go in ${storeOf(capability)}.`,
    );
  const connection =
    entry.kind === "provider-adapter" ? withVariables(store, key, adapter) : adapter.connection;
  const { roles = [], variables: _variables, ...base } = adapter;
  const own = { ...base, connection } as ProviderAdapter;
  const wrap = (value: ProviderAdapter): ProviderSourceInput =>
    entry.kind === "provider-adapter"
      ? value
      : ({ ...entry, adapter: value } as unknown as ProviderSourceInput);
  return [
    [capability, wrap(own)],
    ...roles.map(
      (role) =>
        [
          role.capability.id,
          wrap({
            ...own,
            capability: role.capability,
            adapterId: role.adapterId,
            behavior: role.behavior,
            features: role.features,
          } as ProviderAdapter),
        ] as const,
    ),
  ];
}

/**
 * Adds a variable reference for each connection field that no option gives. The entry `default`
 * and every `providers` entry read the plain names; another key reads `<KEY>_<NAME>`, then the
 * plain name.
 * @param store - The `defineApp` key holding the entry.
 * @param key - The entry key.
 * @param adapter - The authored adapter.
 * @returns The connection values with the variable references added.
 */
function withVariables(
  store: AppEntryStore,
  key: string,
  adapter: ProviderAdapter,
): ProviderConnectionValues {
  const connection: Record<string, ProviderConnectionValues[string]> = { ...adapter.connection };
  for (const [field, variable] of Object.entries(adapter.variables ?? {})) {
    if (Object.hasOwn(connection, field)) continue;
    connection[field] =
      store === "providers" || key === "default"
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
    stores.flatMap((store) =>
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
  ]) {
    const selected = pick(named(capability, APP_ENTRY_STORES));
    if (selected !== undefined) result[capability] = selected;
  }
  const services = named("job", ["providers"]);
  const job = services.length > 0 ? pick(services) : pick(named("job", ["database"]));
  if (job !== undefined) result.job = job;
  return result;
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
