/**
 * The variables of the stores an application uses, checked before any provider starts. Development
 * and production read the same names, and nothing local stands in for a missing one: a store with
 * none of its required variables is `RELKIT_PROVIDER_ENV_MISSING`, one with some of them is
 * `RELKIT_PROVIDER_ENV_INCOMPLETE`. Every store is listed at once, by name only, never a value. An
 * empty value counts as unset.
 */
import type { ProviderBindingNode } from "../graph/index.js";
import { databaseEntry, databaseProfiles, failure, isSet } from "./store-entries.js";
import { storeSharingError } from "./store-sharing.js";
import type {
  StoreConnection,
  StoreEnvironmentError,
  StoreEnvironmentInput,
} from "./store-environment.types.js";
export type {
  StoreConnection,
  StoreEnvironmentError,
  StoreEnvironmentInput,
} from "./store-environment.types.js";

/**
 * Checks every store connection the application uses, then whether two of them share a bucket or a
 * database they may not share.
 * @param input - Graph, application, variables, database services and whether this is `relkit dev`.
 * @returns The first failure, or undefined when every store can start.
 * @example const error = storeEnvironmentError({ graph, application, values: process.env, databaseServices: [], development: false });
 */
export function storeEnvironmentError(
  input: StoreEnvironmentInput,
): StoreEnvironmentError | undefined {
  const connections = storeConnections(input);
  const missing: string[] = [];
  const incomplete: string[] = [];
  for (const connection of connections) {
    const required = Object.entries(connection.refs).filter(
      ([field]) => connection.required[field] === true,
    );
    const unset = required.filter(([, ref]) => !isSet(input.values, ref.name, ref.fallback));
    if (unset.length === 0) continue;
    const names = unset.map(([, ref]) => variableNames(ref));
    (unset.length === required.length ? missing : incomplete).push(
      `  ${connection.entry.padEnd(width(connections))}  needs ${names.join(", ")}`,
    );
  }
  if (missing.length > 0 || incomplete.length > 0) {
    const code =
      missing.length > 0 ? "RELKIT_PROVIDER_ENV_MISSING" : "RELKIT_PROVIDER_ENV_INCOMPLETE";
    const hint = input.development ? ["Run `relkit docker`, then `docker compose up -d`."] : [];
    return failure(code, [...missing, ...incomplete, ...hint].join("\n"));
  }
  return storeSharingError(input, connections);
}

/**
 * Names the required variables of one `providers` entry that are not set, such as
 * `EMAIL_RESEND_API_KEY or RESEND_API_KEY` for the entry `email`, so the Inspector can say where a
 * test send goes. A name with a fallback is listed with it, as the startup check lists it.
 * @param input - Graph, application and variables; database services are not read.
 * @param entry - The entry's key in `providers`, such as `email`.
 * @returns The unset names, or none when the entry can start or no feature uses it.
 * @example const missing = missingEntryVariables({ graph, application, values, databaseServices: [], development: true }, "email");
 */
export function missingEntryVariables(
  input: StoreEnvironmentInput,
  entry: string,
): readonly string[] {
  const connection = storeConnections({ ...input, databaseServices: [] }).find(
    (candidate) => candidate.entry === `providers.${entry}`,
  );
  if (connection === undefined) return [];
  return Object.entries(connection.refs)
    .filter(([field]) => connection.required[field] === true)
    .filter(([, ref]) => !isSet(input.values, ref.name, ref.fallback))
    .map(([, ref]) => variableNames(ref));
}

/**
 * Lists the connections to check: each provider binding a feature uses, and each `database` entry a
 * database service opens from, under the `defineApp` key the developer wrote.
 * @param input - Graph, application and database services.
 * @returns One connection per entry, sorted by entry name.
 */
export function storeConnections(input: StoreEnvironmentInput): readonly StoreConnection[] {
  const used = new Set(
    input.graph.edges.flatMap((edge) => (edge.kind === "uses-provider-profile" ? [edge.to] : [])),
  );
  const result = new Map<string, StoreConnection>();
  for (const node of input.graph.nodes) {
    if (node.kind !== "provider" || !used.has(node.id)) continue;
    const entry = `${storeKey(node)}.${node.profile}`;
    if (!result.has(entry)) result.set(entry, bindingConnection(entry, node));
  }
  const profiles = databaseProfiles(input.application);
  for (const service of input.databaseServices) {
    const key = databaseEntry(input.application, service.connection);
    const adapter = key === undefined ? undefined : profiles[key]?.adapter;
    if (key === undefined || adapter === undefined || result.has(`database.${key}`)) continue;
    result.set(`database.${key}`, {
      entry: `database.${key}`,
      required: Object.fromEntries(
        Object.entries(adapter.connectionContract?.fields ?? {}).map(([field, contract]) => [
          field,
          contract.required === true && contract.default === undefined,
        ]),
      ),
      refs: refsOf(adapter.connection ?? {}),
    });
  }
  return [...result.values()].sort((left, right) => left.entry.localeCompare(right.entry));
}

/**
 * Names the `defineApp` key of a binding: realtime and agent state live in `cache`, buckets in
 * `storage`, Postgres jobs and events in `database`, push services in the category `push` of
 * `providers`, and other services and models in `providers`.
 * @param node - Provider binding. @returns The key.
 */
function storeKey(node: ProviderBindingNode): string {
  if (
    node.capability === "cache" ||
    node.capability === "realtime" ||
    node.capability === "agent-state"
  )
    return "cache";
  if (node.capability === "bucket") return "storage";
  if (
    (node.capability === "job" || node.capability === "event") &&
    node.adapter.adapterId.startsWith("postgres")
  )
    return "database";
  return node.capability === "push" ? "providers.push" : "providers";
}

/**
 * Projects one graph binding into a connection.
 * @param entry - Display name. @param node - Binding. @returns Its required fields and variables.
 */
function bindingConnection(entry: string, node: ProviderBindingNode): StoreConnection {
  return {
    entry,
    binding: node,
    required: Object.fromEntries(
      Object.entries(node.adapter.connectionContract).map(([field, contract]) => [
        field,
        contract.required && contract.default === undefined,
      ]),
    ),
    refs: Object.fromEntries(
      node.namedValues.map((value) => [
        value.field,
        { name: value.name, ...(value.fallback === undefined ? {} : { fallback: value.fallback }) },
      ]),
    ),
  };
}

/**
 * Reads the variable references of an adapter's connection.
 * @param connection - Authored connection values. @returns Each referenced field's names.
 */
function refsOf(connection: Readonly<Record<string, unknown>>): StoreConnection["refs"] {
  return Object.fromEntries(
    Object.entries(connection).flatMap(([field, value]) => {
      const ref = value as {
        readonly kind?: unknown;
        readonly name?: unknown;
        readonly fallback?: unknown;
      };
      if (ref?.kind !== "binding-value-ref" || typeof ref.name !== "string") return [];
      return [
        [
          field,
          {
            name: ref.name,
            ...(typeof ref.fallback === "string" ? { fallback: ref.fallback } : {}),
          },
        ],
      ];
    }),
  );
}

/** @param connections - Listed connections. @returns The column width of their names. */
function width(connections: readonly StoreConnection[]): number {
  return Math.max(...connections.map((connection) => connection.entry.length));
}

/**
 * Names one variable reference as the listings print it.
 * @param ref - The reference, with the plain name it falls back to when it has one.
 * @returns `NAME`, or `NAME or FALLBACK`.
 */
function variableNames(ref: StoreConnection["refs"][string]): string {
  return ref.fallback === undefined ? ref.name : `${ref.name} or ${ref.fallback}`;
}
