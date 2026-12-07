/**
 * Stores that two entries may not share. RelKit keeps its own data under each entry's key, so jobs,
 * events, caches and agent threads may share a server; buckets and an application's tables have no
 * such key. Two `storage` entries on one endpoint and bucket stop the start with
 * `RELKIT_STORAGE_SHARED_BUCKET`, and two database services on one database with
 * `RELKIT_DATABASE_SHARED`, so a named entry whose variable is unset does not quietly fall back onto
 * the main bucket or database. Messages name entries and variables, never values.
 */
import { databaseEntry, databaseProfiles, failure } from "./store-entries.js";
import type {
  StoreConnection,
  StoreEnvironmentError,
  StoreEnvironmentInput,
} from "./store-environment.types.js";

/**
 * Finds the first pair of entries that resolve to one bucket, then to one database.
 * @param input - Variables, application and database services.
 * @param connections - The connections the variables check accepted.
 * @returns The failure, or undefined when nothing is shared.
 */
export function storeSharingError(
  input: StoreEnvironmentInput,
  connections: readonly StoreConnection[],
): StoreEnvironmentError | undefined {
  const buckets = connections.filter((connection) => connection.binding?.capability === "bucket");
  const seen = new Map<string, StoreConnection>();
  for (const bucket of buckets) {
    const identity = [field(input, bucket, "endpoint"), field(input, bucket, "bucketName")].join(
      "\0",
    );
    const first = seen.get(identity);
    if (first === undefined) {
      seen.set(identity, bucket);
      continue;
    }
    const name = ownVariable(input, [first, bucket], "bucketName");
    return failure(
      "RELKIT_STORAGE_SHARED_BUCKET",
      `  ${first.entry} and ${bucket.entry} resolve to the same endpoint and bucket.${name === undefined ? "" : ` Set ${name} to a bucket of its own.`}`,
    );
  }
  return databaseSharingError(input);
}

/**
 * Finds two database services whose entries resolve to one server and database, or one file.
 * @param input - Application, database services and variables.
 * @returns The failure, or undefined.
 */
function databaseSharingError(input: StoreEnvironmentInput): StoreEnvironmentError | undefined {
  const profiles = databaseProfiles(input.application);
  const seen = new Map<string, { readonly id: string; readonly entry: string }>();
  for (const service of input.databaseServices) {
    const entry = databaseEntry(input.application, service.connection);
    const connection = profiles[entry ?? ""]?.adapter?.connection;
    if (entry === undefined || connection === undefined) continue;
    const identity = databaseIdentity(
      value(input.values, connection.url) ?? value(input.values, connection.path),
    );
    if (identity === undefined) continue;
    const first = seen.get(identity);
    if (first === undefined) {
      seen.set(identity, { id: service.id, entry });
      continue;
    }
    const services = `database services "${first.id}" and "${service.id}"`;
    if (first.entry === entry)
      return failure(
        "RELKIT_DATABASE_SHARED",
        `  ${services} both open database.${entry}. Give one its own entry and name it with connection.`,
      );
    const name = [entry, first.entry]
      .map((key) => refOf(profiles[key]?.adapter?.connection))
      .find(
        (ref) =>
          ref !== undefined && ref.fallback !== undefined && !present(input.values, ref.name),
      )?.name;
    return failure(
      "RELKIT_DATABASE_SHARED",
      `  ${services} open database.${first.entry} and database.${entry}, which resolve to the same database.${name === undefined ? "" : ` Set ${name}.`}`,
    );
  }
  return undefined;
}

/**
 * Names one database: server, port and database name of a URL, or a normalized file path.
 * @param location - Resolved URL or path. @returns A comparable identity, or undefined.
 */
function databaseIdentity(location: string | undefined): string | undefined {
  if (location === undefined) return undefined;
  if (/^[a-z][a-z0-9+.-]*:\/\//iu.test(location)) {
    try {
      const url = new URL(location);
      return `${url.hostname.toLowerCase()}:${url.port || "5432"}/${decodeURIComponent(url.pathname.slice(1))}`;
    } catch {
      return location;
    }
  }
  const segments: string[] = [];
  for (const segment of location.replace(/^file:/u, "").split(/[\\/]+/u)) {
    if (segment === "" || segment === ".") continue;
    if (segment === ".." && segments.length > 0 && segments.at(-1) !== "..") segments.pop();
    else segments.push(segment);
  }
  return `file:${location.startsWith("/") ? "/" : ""}${segments.join("/")}`;
}

/**
 * Picks the variable to set: the own name of an entry that fell back to the plain one.
 * @param input - Variables. @param pair - The two entries, first and second.
 * @param field - Connection field. @returns The name, or the second entry's own name.
 */
function ownVariable(
  input: StoreEnvironmentInput,
  pair: readonly StoreConnection[],
  field: string,
): string | undefined {
  const refs = pair.map((connection) => connection.refs[field]);
  return (
    refs.find((ref) => ref?.fallback !== undefined && !present(input.values, ref.name))?.name ??
    refs[1]?.name
  );
}

/**
 * Resolves one field of a binding: its variable, else its plain name, else the authored value.
 * @param input - Variables. @param connection - Entry. @param name - Field.
 * @returns The value, or an empty string.
 */
function field(input: StoreEnvironmentInput, connection: StoreConnection, name: string): string {
  const ref = connection.refs[name];
  if (ref !== undefined) return value(input.values, { kind: "binding-value-ref", ...ref }) ?? "";
  const authored = connection.binding?.adapter.connection[name];
  return typeof authored === "string" ? authored : "";
}

/**
 * Resolves an authored connection value: a literal, or the variable it references.
 * @param values - Variables. @param authored - Literal or reference. @returns The value, if any.
 */
function value(values: Readonly<Record<string, unknown>>, authored: unknown): string | undefined {
  if (typeof authored === "string") return authored;
  const ref = refOf(authored);
  if (ref === undefined) return undefined;
  for (const name of [ref.name, ref.fallback])
    if (name !== undefined && present(values, name)) return (values[name] as string).trim();
  return undefined;
}

/**
 * Reads a variable reference.
 * @param authored - Connection value, or a connection holding `url`/`path`.
 * @returns Its names, or undefined.
 */
function refOf(
  authored: unknown,
): { readonly name: string; readonly fallback?: string } | undefined {
  const candidate = authored as Record<string, unknown> | undefined;
  const ref = (
    candidate?.kind === "binding-value-ref" ? candidate : (candidate?.url ?? candidate?.path)
  ) as Record<string, unknown> | undefined;
  if (ref?.kind !== "binding-value-ref" || typeof ref.name !== "string") return undefined;
  return {
    name: ref.name,
    ...(typeof ref.fallback === "string" ? { fallback: ref.fallback } : {}),
  };
}

/** @param values - Variables. @param name - Name. @returns Whether it holds a non-empty value. */
function present(values: Readonly<Record<string, unknown>>, name: string): boolean {
  return typeof values[name] === "string" && (values[name] as string).trim() !== "";
}
