/** Conflicts between `defineApp` entries that `relkit check` reports. */
import { upperSnake } from "./app-entry-stores.js";

const CONFLICT = "RELKIT_APP_ENTRY_NAME_CONFLICT";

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
      throw new TypeError(
        `${CONFLICT}: ${store}.${other} and ${store}.${key} both read ${prefix}_* variables. Rename one.`,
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
  for (const [key, capabilities] of Object.entries(entries.providers ?? {}))
    if (capabilities.includes("job") && entries.database?.[key]?.includes("job") === true)
      throw new TypeError(
        `${CONFLICT}: database.${key} and providers.${key} both run jobs. Rename providers.${key}, for example to "${key === "inngest" ? "jobs" : "inngest"}".`,
      );
}

/**
 * Rejects two `providers` entries of one function that read the same variables, because
 * neither has an option that names its own.
 * @param providers - The authored `providers` entries.
 * @throws TypeError naming both entries.
 */
export function sharedVariableConflicts(providers: unknown): void {
  if (providers === null || typeof providers !== "object") return;
  const seen = new Map<string, string>();
  for (const [key, entry] of Object.entries(providers).sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    const adapter = entry as {
      readonly adapterId?: string;
      readonly connection?: object;
      readonly variables?: object;
    };
    const unnamed = Object.keys(adapter.variables ?? {}).filter(
      (field) => !Object.hasOwn(adapter.connection ?? {}, field),
    );
    if (unnamed.length === 0) continue;
    const identity = `${adapter.adapterId}:${unnamed.sort().join(",")}`;
    const other = seen.get(identity);
    if (other !== undefined)
      throw new TypeError(
        `${CONFLICT}: providers.${other} and providers.${key} read the same variables. Pass the names of one as options.`,
      );
    seen.set(identity, key);
  }
}
