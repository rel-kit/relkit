/**
 * Which database service each member of an import is bound to (design D13, Labs). A member lists the
 * default database, `"database"`; the engine gives it the one its import is bound to instead. The
 * import's hooks are the application's code, so they keep the application's default database.
 */
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import type { ImportedMember } from "./import-state.types.js";

// Shared so a binding made at startup is found by the engine of another package copy. The key is the
// `dependencies` a member's own instance holds: it is what lists the database, every copy of the
// descriptor keeps it, and a second application's member of the same name has another.
const databases = sharedAcrossCopies("import-databases@2", () => new WeakMap<object, string>());

/**
 * Records the database service an import is bound to; a later binding of the same members wins.
 * @param members - The import's members, without its hooks.
 * @param database - The stored ID of the database service.
 * @experimental
 */
export function recordImportDatabase(members: Iterable<ImportedMember>, database: string): void {
  for (const { descriptor } of members) {
    const { dependencies } = descriptor as { readonly dependencies?: object };
    if (dependencies !== undefined) databases.set(dependencies, database);
  }
}

/**
 * The `context.database` of a handler: the database its import is bound to, else the default one.
 * @param base - The databases of the invocation, by stored ID, and the default one.
 * @param owner - The handler's descriptor: its `dependencies`, and its stored ID for messages.
 * @returns The database context; undefined when the application has none.
 * @throws Error when the application runs without the database the import is bound to: the default
 *   one in its place could take the writes.
 * @experimental
 */
export function boundDatabaseOf(
  base: { readonly database?: unknown; readonly databases?: unknown },
  owner: { readonly id: string; readonly dependencies: object },
): unknown {
  const bound = databases.get(owner.dependencies);
  // A context with no map of databases, as a test makes one, has only the database it gives.
  if (bound === undefined || base.databases === undefined) return base.database;
  const all = base.databases as Readonly<Record<string, unknown>>;
  if (!Object.hasOwn(all, bound))
    throw new Error(
      `"${owner.id}" is bound to the database service "${bound}", which is not open.`,
    );
  return all[bound];
}
