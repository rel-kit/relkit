/**
 * The `database` entries a database service opens from, and the helpers both startup store checks
 * share: whether a variable is set, and the coded error they return.
 */
import type { StoreEnvironmentError } from "./store-environment.types.js";

/**
 * Creates a coded startup error.
 * @param code - Public code. @param message - Lines naming entries and variables.
 * @returns The error.
 */
export function failure(
  code: StoreEnvironmentError["code"],
  message: string,
): StoreEnvironmentError {
  return Object.assign(new Error(message), { code });
}

/**
 * Picks the `database` entry of a database service, as the selection rule does.
 * @param application - Application descriptor. @param requested - The service's `connection`.
 * @returns The entry key, or undefined when none can be chosen.
 */
export function databaseEntry(
  application: unknown,
  requested: string | undefined,
): string | undefined {
  const names = Object.keys(databaseProfiles(application));
  const defaults = (
    application as { readonly defaults?: { readonly database?: unknown } } | undefined
  )?.defaults;
  const selected =
    requested ??
    (typeof defaults?.database === "string" ? defaults.database : undefined) ??
    (names.length === 1 ? names[0] : undefined);
  return selected !== undefined && names.includes(selected) ? selected : undefined;
}

/**
 * Reads the `database` entries of the application descriptor.
 * @param application - Application descriptor. @returns Entries by key.
 */
export function databaseProfiles(
  application: unknown,
): Readonly<Record<string, { readonly adapter?: DatabaseAdapter }>> {
  const database = (
    application as { readonly database?: { readonly profiles?: unknown } } | undefined
  )?.database;
  const profiles = database?.profiles;
  return profiles !== null && typeof profiles === "object"
    ? (profiles as Record<string, { readonly adapter?: DatabaseAdapter }>)
    : {};
}

/** The fields of a `database` entry's adapter that the check reads. */
interface DatabaseAdapter {
  readonly adapterId?: string;
  readonly connectionContract?: {
    readonly fields?: Readonly<
      Record<string, { readonly required?: boolean; readonly default?: unknown }>
    >;
  };
  readonly connection?: Readonly<Record<string, unknown>>;
}

/**
 * Tells whether a variable, or its fallback, has a non-empty value.
 * @param values - Variables. @param name - Own name. @param fallback - Plain name.
 * @returns True when one of them is set and not empty.
 */
export function isSet(
  values: Readonly<Record<string, unknown>>,
  name: string,
  fallback?: string,
): boolean {
  const present = (key: string | undefined) =>
    key !== undefined && typeof values[key] === "string" && (values[key] as string).trim() !== "";
  return present(name) || present(fallback);
}
