/**
 * Binds imports to the application's database services (design D11, D13 and D15, Labs). An import
 * whose export needs a database is bound to one service: the one on the entry its `database` option
 * names, else the only service on a driver the export runs on, else the `default: true` one. Its
 * entities are then registered in that service under the import's prefix. `relkit check`, startup and
 * `relkit db migrate` bind the same way, so each sees the same tables.
 */
import { entityRuntimeOf } from "../database/define-entity.js";
import { setImportedEntities, type ImportedEntityEntry } from "../database/imported-entities.js";
import { isBuiltInPackage, mountCallOf, mountLabel } from "./built-in.js";
import { exportContractOf } from "./export-contract.js";
import { exportMembersOf } from "./export-members.js";
import { recordImportDatabase } from "./import-bindings.js";
import { importEntityInstances } from "./import-entities.js";
import { ImportConflictError } from "./import-errors.js";
import type { ImportRequirementIssue } from "./import-requirements.js";
import type { ImportState } from "./import-state.types.js";

/**
 * A database service of the application, as the binding reads it.
 * @experimental
 */
export interface DatabaseCandidate {
  /** The service's name. */
  readonly name: string;
  /** The declaration from `defineDatabase`. */
  readonly service: object;
  /** The database entry it opens, when the application has it. */
  readonly entry: string | undefined;
  /** That entry's driver, such as `postgres`; undefined when unknown. */
  readonly driver: string | undefined;
  /** Whether it is `context.database`. */
  readonly isDefault: boolean;
}

/**
 * Binds each import that needs a database and registers its entities in the bound service.
 * @param imports - Each import with its application service name, as `importsAmong` gives them.
 * @param databases - The application's database services.
 * @returns One issue per import that no service can serve; registers nothing for those.
 * @throws ImportConflictError when an imported table, entity or accessor is already taken.
 * @experimental
 */
export function bindImportDatabases(
  imports: ReadonlyMap<ImportState, string>,
  databases: readonly DatabaseCandidate[],
): readonly ImportRequirementIssue[] {
  const issues: ImportRequirementIssue[] = [];
  const bound = new Map<object, ImportedEntityEntry[]>();
  for (const [state, name] of imports) {
    const contract = exportContractOf(state.exported);
    const entities = (exportMembersOf(state.exported) ?? []).filter(
      (member) => member.kind === "entity",
    );
    const needs = contract?.requirements.some((requirement) => requirement.kind === "database");
    if (entities.length === 0 && needs !== true) continue;
    const chosen = chooseImportDatabase(
      name,
      state.packageName,
      state.options["database"],
      contract?.drivers ?? [],
      databases,
    );
    if ("code" in chosen) {
      issues.push(chosen);
      continue;
    }
    const made = [...(state.made?.members.values() ?? [])];
    recordImportDatabase(
      made.filter((member) => !member.key.startsWith("hook:")),
      chosen.name,
    );
    const entries = importEntityInstances(state, entities, name);
    bound.set(chosen.service, [...(bound.get(chosen.service) ?? []), ...entries]);
  }
  for (const database of databases) {
    const entries = bound.get(database.service) ?? [];
    assertFree(database, entries);
    setImportedEntities(database.service, entries);
  }
  return issues;
}

/**
 * Binds the imports among an application's descriptors to its database services, reading each
 * service's entry and driver from the application, as startup, the test harness and
 * `relkit db migrate` do before any database opens.
 * @param imports - Each import with its application service name, as `importsAmong` gives them.
 * @param application - The value `defineApp` returned.
 * @param services - The database services, by name.
 * @returns One issue per import that no service can serve.
 * @throws ImportConflictError when an imported table, entity or accessor is already taken.
 * @experimental
 */
export function bindApplicationDatabases(
  imports: ReadonlyMap<ImportState, string>,
  application: unknown,
  services: Readonly<Record<string, object>>,
): readonly ImportRequirementIssue[] {
  if (imports.size === 0) return [];
  const database: unknown =
    application !== null && typeof application === "object"
      ? Reflect.get(application, "database")
      : undefined;
  const profiles: unknown =
    database !== null && typeof database === "object" ? Reflect.get(database, "profiles") : {};
  const entries = profiles !== null && typeof profiles === "object" ? profiles : {};
  const names = Object.keys(entries);
  const all = Object.entries(services);
  return bindImportDatabases(
    imports,
    all.map(([name, service]) => {
      const capability: Readonly<Record<string, unknown>> =
        Reflect.get(service, "capability") ?? {};
      const entry = entryOf(capability["connection"], names);
      const driver = driverOf(entry === undefined ? undefined : Reflect.get(entries, entry));
      return {
        name,
        service,
        entry,
        driver,
        isDefault: capability["default"] === true || all.length === 1,
      };
    }),
  );
}

/** The entry a database service opens: its `connection`, else the only entry, else `default`. */
function entryOf(connection: unknown, names: readonly string[]): string | undefined {
  if (typeof connection === "string") return connection;
  if (names.length === 1) return names[0];
  return "default";
}

/**
 * The driver of a resolved database entry. The runtime profile keeps it on its adapter
 * (`{ adapter: { adapterId } }`); an older flat profile keeps `adapterId` itself.
 * @param profile - The application's profile of the entry.
 * @returns The driver, or undefined when the profile names none.
 * @experimental
 */
export function driverOf(profile: unknown): string | undefined {
  if (profile === null || typeof profile !== "object") return undefined;
  const adapter: unknown = Reflect.get(profile, "adapter");
  const id: unknown =
    adapter !== null && typeof adapter === "object"
      ? Reflect.get(adapter, "adapterId")
      : Reflect.get(profile, "adapterId");
  return typeof id === "string" ? id : undefined;
}

/** The drivers RelKit's database services run on. */
const ALL_DRIVERS = ["sqlite", "postgres", "mysql", "mongo"] as const;

/**
 * The database service an import is bound to: the one on the entry its `database` option names,
 * else the only one on a driver the export runs on, else the `default: true` one.
 * @param service - The import's service name.
 * @param packageName - The package's name, for messages.
 * @param given - The import's `database` option.
 * @param drivers - The drivers the export runs on; empty for any.
 * @param databases - The application's database services.
 * @returns The chosen service, or the issue that stops the import.
 * @experimental
 */
export function chooseImportDatabase<Candidate extends Omit<DatabaseCandidate, "service">>(
  service: string,
  packageName: string,
  given: unknown,
  drivers: readonly string[],
  databases: readonly Candidate[],
): Candidate | ImportRequirementIssue {
  const supported = databases.filter(
    (database) =>
      drivers.length === 0 || database.driver === undefined || drivers.includes(database.driver),
  );
  const named =
    typeof given === "string"
      ? supported.filter((database) => database.entry === given)
      : supported;
  if (named.length === 1) return named[0]!;
  const fallback = named.find((database) => database.isDefault);
  if (named.length > 1 && fallback !== undefined && typeof given !== "string") return fallback;
  // A package whose entities run on every driver names none.
  const every = ALL_DRIVERS.every((driver) => drivers.includes(driver));
  const on = drivers.length === 0 || every ? "" : ` on ${drivers.join(" or ")}`;
  const self = `The ${mountLabel(service, packageName)}`;
  if (named.length === 0)
    return {
      code: isBuiltInPackage(packageName)
        ? "RELKIT_NOTIFICATION_DATABASE"
        : "RELKIT_SERVICE_IMPORT_REQUIREMENT",
      service,
      message:
        typeof given === "string"
          ? `${self} names the database entry ${given}, and no database service${on} opens it. Name another entry, or add a database service on it.`
          : `${self} needs a database service${on}, and the application has none. Add one with defineDatabase.`,
    };
  return {
    code: "RELKIT_CONNECTION_REQUIRED",
    service,
    message: `${self} can use the database services ${named.map((database) => database.name).join(", ")}. Pick one by its entry, such as database: "${named[0]!.entry ?? "default"}" in its ${mountCallOf(packageName)} call.`,
  };
}

/** Fails when an imported entity takes a table, an entity name or an accessor already in use. */
function assertFree(database: DatabaseCandidate, entries: readonly ImportedEntityEntry[]): void {
  const runtime = (database.service as { readonly capability?: { readonly entities?: unknown } })
    .capability;
  const own = (Array.isArray(runtime?.entities) ? runtime.entities : []).filter(
    (node: { readonly imported?: unknown }) => node.imported === undefined,
  ) as readonly { readonly name: string; readonly entity: string; readonly table: string }[];
  const taken = new Map<string, string>();
  for (const node of own) {
    taken.set(`table:${node.table}`, `the entity ${node.entity}`);
    taken.set(`entity:${node.entity}`, `the entity ${node.entity}`);
    taken.set(`accessor:${node.name}`, `the entity ${node.entity}`);
  }
  for (const entry of entries) {
    const record = entityRuntimeOf(entry.entity);
    for (const [kind, value] of [
      ["table", record.table],
      ["entity", record.name],
      ["accessor", entry.accessor],
    ] as const) {
      const owner = taken.get(`${kind}:${value}`);
      if (owner !== undefined)
        throw new ImportConflictError({
          name: `${kind} ${value}`,
          owners: [owner, `the ${mountLabel(entry.service, entry.packageName)}`],
          fix: `Mount it under another folder name, such as src/services/${entry.service}Imported/service.ts.`,
        });
      taken.set(`${kind}:${value}`, `the ${mountLabel(entry.service, entry.packageName)}`);
    }
  }
}
