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
  /** The URLs of the entry's read replicas (Labs). */
  readonly replicas?: readonly string[];
  /** How long a read waits for a replica to catch up, in milliseconds (Labs). */
  readonly replicaWaitMs?: number;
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
    readonly behavior?: {
      readonly value?: {
        readonly pool?: { readonly max?: number };
        readonly replicas?: readonly unknown[];
        readonly replicaWaitMs?: number;
      };
    };
  };
  const poolMax = adapter.behavior?.value?.pool?.max;
  const replicas = adapter.behavior?.value?.replicas?.map((replica, index) =>
    replicaUrl(replica, `database.${entry}.replicas[${index}]`, values),
  );
  return {
    entry,
    adapterId: adapter.adapterId ?? "unknown",
    ...(typeof resolved.url === "string" ? { url: resolved.url } : {}),
    ...(typeof resolved.path === "string" ? { path: resolved.path } : {}),
    ...(typeof poolMax === "number" ? { poolMax } : {}),
    ...(typeof resolved.tablePrefix === "string" ? { tablePrefix: resolved.tablePrefix } : {}),
    ...(replicas === undefined || replicas.length === 0 ? {} : { replicas }),
    ...(typeof adapter.behavior?.value?.replicaWaitMs === "number"
      ? { replicaWaitMs: adapter.behavior.value.replicaWaitMs }
      : {}),
  };
}

/**
 * Resolves one replica: a URL, or a binding reference read from the variables.
 * @param value - The serialized replica.
 * @param path - The replica's place, for messages.
 * @param values - Variable values.
 * @returns The URL.
 * @throws TypeError naming the variable when it has no value.
 */
function replicaUrl(
  value: unknown,
  path: string,
  values: Readonly<Record<string, string | undefined>>,
): string {
  if (typeof value === "string") return value;
  const ref = value as { readonly name?: unknown; readonly fallback?: unknown } | null;
  const name = typeof ref?.name === "string" ? ref.name : undefined;
  const resolved = (name === undefined ? undefined : values[name]) ?? ref?.fallback;
  if (typeof resolved !== "string" || resolved === "")
    throw new TypeError(`${path} needs ${name ?? "a URL"}: set it in the environment`);
  return resolved;
}
