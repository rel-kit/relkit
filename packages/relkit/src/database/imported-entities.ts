/**
 * The entities imported services add to a database service (design D13 and D14, Labs). An import's
 * entities are registered in the database service it is bound to, without an entry in its `entities`
 * map: the host that binds the import records them here, keyed by the service's declaration, and the
 * service's run-time record and graph node read them from here. The application's repository of an
 * imported entity reads only; the import's own members reach the writing repository through
 * `importedRepositoriesOf`.
 */
import { entityRuntimeOf } from "./define-entity.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import { databaseError } from "./database-errors.js";

/**
 * An entity an import adds to a database service, under its prefixed accessor.
 * @experimental
 */
export interface ImportedEntityEntry {
  /** The accessor in the application, such as `paymentsPayments`. */
  readonly accessor: string;
  /** The accessor the package registered it under, such as `payments`. */
  readonly key: string;
  /** The prefixed instance of the entity. */
  readonly entity: object;
  /** The import's service name, such as `payments`. */
  readonly service: string;
  /** The package's name and installed version. */
  readonly packageName: string;
  readonly version: string;
  /** The entity's table in the package, without the import's prefix. */
  readonly sourceTable: string;
}

const registered = sharedAcrossCopies(
  "imported-database-entities@1",
  () => new WeakMap<object, ReadonlyMap<string, ImportedEntityEntry>>(),
);

/** The methods of a repository that read. */
const READ_METHODS = new Set(["findOne", "findOneOrFail", "findMany", "count", "findNearest"]);

/** The methods that write, which the application's repository of an imported entity refuses. */
const WRITE_METHODS = [
  "insert",
  "insertMany",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
] as const;

const WRITERS = Symbol.for("relkit.database.importedWriters");

/**
 * Records the entities the imports bound to a database service add to it, replacing earlier ones.
 * @param service - The declaration from `defineDatabase`.
 * @param entries - Every imported entity bound to it.
 * @experimental
 */
export function setImportedEntities(
  service: object,
  entries: readonly ImportedEntityEntry[],
): void {
  if (entries.length === 0) registered.delete(service);
  else registered.set(service, new Map(entries.map((entry) => [entry.accessor, entry])));
}

/**
 * The imported entities of a database service.
 * @param service - The declaration from `defineDatabase`.
 * @returns Each entry by accessor; empty when no import is bound to it.
 * @experimental
 */
export function importedEntitiesOf(service: object): ReadonlyMap<string, ImportedEntityEntry> {
  return registered.get(service) ?? new Map();
}

/**
 * The tables of the imported entities registered in a database service, each with its table in the
 * package, which `relkit db migrate create` may find holding its rows.
 * @param service - The declaration from `defineDatabase`.
 * @returns One entry per imported entity; none without an import.
 * @experimental
 */
export function importedTablesOf(
  service: object,
): readonly { readonly table: string; readonly source: string }[] {
  return [...importedEntitiesOf(service).values()].map((entry) => ({
    table: entityRuntimeOf(entry.entity).table,
    source: entry.sourceTable,
  }));
}

/**
 * Makes the application's repositories of imported entities read-only, and keeps the writing ones
 * on the database context for the imports' own view.
 * @param database - The database context's properties, changed in place.
 * @param imported - The accessors of imported entities.
 * @experimental
 */
export function guardImportedRepositories(
  database: Record<string, unknown>,
  imported: ReadonlySet<string>,
): void {
  if (imported.size === 0) return;
  const writers: Record<string, object> = {};
  for (const accessor of imported) {
    const repository = database[accessor] as Readonly<Record<string, unknown>>;
    writers[accessor] = repository;
    database[accessor] = readOnly(accessor, repository);
  }
  Object.defineProperty(database, WRITERS, { value: Object.freeze(writers) });
}

/**
 * The writing repositories of the imported entities of a database context.
 * @param database - A database context, such as `context.database`.
 * @returns Writing repositories by accessor; empty for a context with no imported entity.
 * @experimental
 */
export function importedRepositoriesOf(database: unknown): Readonly<Record<string, object>> {
  if (database === null || typeof database !== "object") return {};
  return (Reflect.get(database, WRITERS) as Readonly<Record<string, object>> | undefined) ?? {};
}

/** The application's repository of an imported entity: its reads, and writes that fail. */
function readOnly(accessor: string, repository: Readonly<Record<string, unknown>>): object {
  const reads = Object.fromEntries(
    Object.entries(repository).filter(
      ([name, value]) => READ_METHODS.has(name) && typeof value === "function",
    ),
  );
  const denied = (method: string) => () =>
    Promise.reject(
      databaseError(
        "RELKIT_SERVICE_IMPORT_WRITE_DENIED",
        `${accessor}.${method} writes an imported entity; nothing was written. Only the import's own members write its tables: call one of its functions instead`,
        accessor,
      ),
    );
  return Object.freeze({
    ...reads,
    ...Object.fromEntries(WRITE_METHODS.map((method) => [method, denied(method)])),
  });
}
