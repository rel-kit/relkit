/** Conflicts between `defineApp` entries that `relkit check` reports. */
import { codedTypeError } from "../diagnostics/failure/index.js";
import type { ProviderEntrySource } from "./app-provider-categories.js";
import { upperSnake } from "./app-entry-stores.js";

const conflict = (message: string, text: string) =>
  codedTypeError({ code: "RELKIT_APP_ENTRY_NAME_CONFLICT", message, fix: { text } });

/**
 * Rejects two keys of one store that read the same variables.
 * @param store - The `defineApp` key.
 * @param keys - Its entry keys.
 * @throws TypeError coded `RELKIT_APP_ENTRY_NAME_CONFLICT` naming both keys.
 */
export function entryKeyConflicts(store: string, keys: readonly string[]): void {
  if (store === "providers") return;
  const seen = new Map<string, string>();
  for (const key of [...keys].sort()) {
    const prefix = upperSnake(key);
    const other = seen.get(prefix);
    if (other !== undefined)
      throw conflict(
        `${store}.${other} and ${store}.${key} both read ${prefix}_* variables.`,
        "Rename one.",
      );
    seen.set(prefix, key);
  }
}

/**
 * Rejects a job service of `providers` that shares its key with a database entry that runs jobs,
 * because `connection` on a job names either one.
 * @param entries - The capabilities each entry serves, by store and key.
 * @throws TypeError coded `RELKIT_APP_ENTRY_NAME_CONFLICT` naming both entries.
 */
export function jobEntryConflicts(
  entries: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>,
): void {
  const services = ["providers", "providers.jobs"].flatMap((group) =>
    Object.entries(entries[group] ?? {}),
  );
  for (const [key, capabilities] of services)
    if (capabilities.includes("job") && entries.database?.[key]?.includes("job") === true)
      throw conflict(
        `database.${key} and providers.${key} both run jobs.`,
        `Rename providers.${key}, for example to "${key === "inngest" ? "jobs" : "inngest"}".`,
      );
}

/**
 * Rejects two `providers` entries of one function without options whose keys give one variable
 * prefix, such as `live-feed` and `live_feed`. Other entries of one function read their own
 * `<KEY>_<NAME>` variables first, so they no longer clash. The prefix is the entry's key, never its
 * category, so the check runs over the entries of every category together.
 * @param sources - The authored `providers` entries, located.
 * @throws TypeError coded `RELKIT_APP_ENTRY_NAME_CONFLICT` naming both entries.
 */
export function sharedVariableConflicts(sources: readonly ProviderEntrySource[]): void {
  const seen = new Map<string, string>();
  for (const { where, key, entry } of sources) {
    const adapter = (entry ?? {}) as {
      readonly adapterId?: string;
      readonly connection?: object;
      readonly variables?: object;
    };
    const unnamed = Object.keys(adapter.variables ?? {}).filter(
      (field) => !Object.hasOwn(adapter.connection ?? {}, field),
    );
    if (unnamed.length === 0) continue;
    const prefix = key === "default" ? "" : upperSnake(key);
    const identity = `${adapter.adapterId}:${prefix}:${unnamed.sort().join(",")}`;
    const other = seen.get(identity);
    if (other !== undefined)
      throw conflict(`${other} and ${where} both read ${prefix}_* variables.`, "Rename one.");
    seen.set(identity, where);
  }
}
