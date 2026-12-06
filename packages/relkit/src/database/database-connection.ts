/**
 * Resolves the `database` entry of `defineApp` that a database service opens from: the entry it
 * names, else the entry `default`, else the only one, with its URL, path and pool size read from
 * the entry's variables. The generated server calls it before activation; tests pass a connection
 * directly.
 */
import { resolveProviderConnection } from "../provider/binding-resolution.js";

/** The resolved `database` entry a service opens from. */
export interface DatabaseConnection {
  /** The entry key, such as `default`. */
  readonly entry: string;
  /** The entry function: `sqlite`, `postgres` or `mysql`. */
  readonly adapterId: string;
  /** The URL of a `postgres()` or `mysql()` entry. */
  readonly url?: string;
  /** The file path of a `sqlite()` entry; `:memory:` for an in-memory database. */
  readonly path?: string;
  /** The most connections the service's pool opens. */
  readonly poolMax?: number;
  /** The prefix of RelKit's own tables on a Postgres entry (`relkit` by default), kept out of migrations. */
  readonly tablePrefix?: string;
}

/** The application fields the entry is read from. */
interface ApplicationEntries {
  readonly database?: {
    readonly profiles?: Readonly<
      Record<string, { readonly adapter: Parameters<typeof resolveProviderConnection>[0] }>
    >;
  };
  readonly defaults?: { readonly database?: string };
}

/**
 * Resolves the entry a service opens from.
 * @param application - The application descriptor.
 * @param requested - The entry the service names with `connection`.
 * @param values - Variable values, such as the process environment.
 * @returns The connection, or undefined when the application declares no `database` entry.
 * @throws TypeError naming the entries when none can be chosen, or the missing variable.
 */
export function databaseEntryConnection(
  application: object | undefined,
  requested: string | undefined,
  values: Readonly<Record<string, string | undefined>>,
): DatabaseConnection | undefined {
  const entries = application as ApplicationEntries | undefined;
  const profiles = entries?.database?.profiles ?? {};
  const names = Object.keys(profiles).sort();
  if (names.length === 0) return undefined;
  const entry =
    requested ?? entries?.defaults?.database ?? (names.length === 1 ? names[0] : undefined);
  const source = entry === undefined ? undefined : profiles[entry];
  if (entry === undefined || source === undefined)
    throw new TypeError(
      `The database service needs a connection: database entries are ${names.map((name) => `"${name}"`).join(", ")}.`,
    );
  const resolved = resolveProviderConnection(source.adapter, {
    profile: entry,
    bindingId: `database.${entry}`,
    values: values as Readonly<Record<string, never>>,
  });
  const adapter = source.adapter as {
    readonly adapterId?: string;
    readonly behavior?: { readonly value?: { readonly pool?: { readonly max?: number } } };
  };
  const poolMax = adapter.behavior?.value?.pool?.max;
  return {
    entry,
    adapterId: adapter.adapterId ?? "unknown",
    ...(typeof resolved.url === "string" ? { url: resolved.url } : {}),
    ...(typeof resolved.path === "string" ? { path: resolved.path } : {}),
    ...(typeof poolMax === "number" ? { poolMax } : {}),
    ...(typeof resolved.tablePrefix === "string" ? { tablePrefix: resolved.tablePrefix } : {}),
  };
}
