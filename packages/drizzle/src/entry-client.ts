/**
 * Opens and closes a Drizzle service's client from its `database` entry of `defineApp`, for a
 * service that declares no `client`: `postgres()` opens a Postgres pool on the entry's URL and
 * `sqlite()` a SQLite file on its path. The drivers load only when the service activates.
 */
import { resolveProviderConnection } from "relkit/provider";

/** The resolved `database` entry a service opens from. */
export interface DatabaseConnection {
  /** The entry key, such as `default`. */
  readonly entry: string;
  /** The entry function: `postgres` or `sqlite`. */
  readonly adapterId: string;
  /** The Postgres URL of a `postgres()` entry. */
  readonly url?: string;
  /** The file path of a `sqlite()` entry. */
  readonly path?: string;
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
 * Resolves the `database` entry a service opens from: the one it names, else the entry
 * `default`, else the only one, with its URL or path read from the variables.
 * @param application - The application descriptor.
 * @param requested - The entry the service names with `connection`.
 * @param values - Variable values, such as the process environment.
 * @returns The connection, or undefined when the application declares no `database` entry.
 * @throws TypeError naming the entries when none can be chosen, or the missing variable.
 */
export function databaseEntryConnection(
  application: unknown,
  requested: string | undefined,
  values: Readonly<Record<string, unknown>>,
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
  return {
    entry,
    adapterId: (source.adapter as { readonly adapterId?: string }).adapterId ?? "unknown",
    ...(typeof resolved.url === "string" ? { url: resolved.url } : {}),
    ...(typeof resolved.path === "string" ? { path: resolved.path } : {}),
  };
}

/** A client opened from an entry; both drivers expose how to close it. */
type EntryClient = { readonly $client: { end?: () => Promise<void>; close?: () => void } };

/**
 * Opens the client of the service's `database` entry.
 * @param context - Activation context carrying the resolved entry.
 * @returns The Drizzle database of the entry's dialect.
 * @throws TypeError when the application declares no entry the service can use.
 */
export async function openEntryClient(context: {
  readonly connection?: DatabaseConnection;
}): Promise<unknown> {
  const connection = context.connection;
  if (connection === undefined)
    throw new TypeError(
      "The database service has no client and no database entry: add database: { default: postgres() } or sqlite() to defineApp.",
    );
  if (connection.adapterId === "postgres" && connection.url !== undefined)
    return (await import("./pg-client/index.js")).openPostgresDatabase(connection.url);
  if (connection.adapterId === "sqlite" && connection.path !== undefined)
    return (await import("./sqlite-client/index.js")).openSqliteDatabase(connection.path);
  throw new TypeError(
    `database.${connection.entry} is ${connection.adapterId}(), which the Drizzle service cannot open; pass client.`,
  );
}

/**
 * Closes a client that {@link openEntryClient} opened.
 * @param database - The opened client.
 * @returns Completion after the pool ends or the file closes.
 */
export async function closeEntryClient(database: unknown): Promise<void> {
  const client = (database as EntryClient).$client;
  if (typeof client.end === "function") await client.end();
  else client.close?.();
}
