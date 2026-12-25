/**
 * The entities of an import (design D13, Labs). Each entity of the export becomes an instance with the
 * import's folder as a prefix on its name, its table and its accessor: `Payment` with the table
 * `payments`, registered as `payments`, becomes `PaymentsPayment` on `payments_payments`, reached as
 * `paymentsPayments`. A relation of one entity to another of the export returns the other's instance.
 * The instances of an import are made once per service name.
 */
import { isBuiltInPackage } from "./built-in.js";
import { entityRuntimeOf, entityValue } from "../database/define-entity.js";
import type { EntityRuntime } from "../database/define-entity.types.js";
import type { ImportedEntityEntry } from "../database/imported-entities.js";
import { sharedAcrossCopies } from "../invocation/package-identity.js";
import { exportContractOf } from "./export-contract.js";
import type { ExportEntity } from "./export-contract.types.js";
import type { ExportMember } from "./export-members.js";
import type { ImportState } from "./import-state.types.js";

const made = sharedAcrossCopies(
  "imported-entity-instances@1",
  () =>
    new WeakMap<
      object,
      { readonly name: string; readonly entries: readonly ImportedEntityEntry[] }
    >(),
);

/**
 * The prefixed instances of an import's entities.
 * @param state - The import, which keys the cache.
 * @param entities - The export's entity members, each named `<service>.<registered key>`.
 * @param name - The application's service name, `<folder>` in camelCase.
 * @returns One entry per entity; the same objects on every call with the same name.
 * @throws TypeError when the import was already made under another name.
 * @experimental
 */
export function importEntityInstances(
  state: ImportState,
  entities: readonly ExportMember[],
  name: string,
): readonly ImportedEntityEntry[] {
  const cached = made.get(state);
  if (cached !== undefined) {
    if (cached.name !== name)
      throw new TypeError(`This import is ${cached.name}; it cannot also be ${name}.`);
    return cached.entries;
  }
  const contract = exportContractOf(state.exported);
  const instances = new Map<object, object>();
  const runtimes = entities.map((member) => {
    const runtime = entityRuntimeOf(member.descriptor);
    const instance = entityValue(prefixedRuntime(runtime, name, instances));
    instances.set(member.descriptor, instance);
    return { member, instance, runtime };
  });
  const entries = runtimes.map(({ member, instance, runtime }) => {
    const key = member.name.slice(member.name.indexOf(".") + 1);
    return Object.freeze({
      accessor: `${name}${key.charAt(0).toUpperCase()}${key.slice(1)}`,
      key,
      entity: instance,
      service: name,
      packageName: contract?.package.name ?? "an unknown package",
      version: contract?.package.version ?? "0.0.0",
      sourceTable: runtime.table,
    });
  });
  made.set(state, { name, entries });
  return entries;
}

/**
 * The entities of an import once it is bound to a database service.
 * @param state - The import.
 * @returns Each entity's package key and application accessor; empty before binding.
 * @experimental
 */
export function boundEntitiesOf(
  state: ImportState,
): readonly { readonly key: string; readonly accessor: string }[] {
  return made.get(state)?.entries ?? [];
}

/**
 * The graph nodes of an import's entities, from its contract: each as the database service's graph
 * lists an entity, under its prefixed accessor, entity name and table.
 * @param entities - The contract's entities.
 * @param name - The application's service name.
 * @param packageName - The package the export comes from.
 * @param version - Its installed version.
 * @returns One node per entity.
 * @experimental
 */
export function importedEntityNodes(
  entities: readonly ExportEntity[],
  name: string,
  packageName: string,
  version: string,
): readonly {
  readonly name: string;
  readonly entity: string;
  readonly table: string;
  readonly fields: readonly {
    readonly name: string;
    readonly kind: string;
    readonly unique: boolean;
    readonly primary: boolean;
  }[];
  readonly methods: readonly string[];
  readonly imported: {
    readonly service: string;
    readonly package: string;
    readonly version: string;
    readonly key: string;
    readonly columns: readonly string[];
    /** The columns MySQL compares exactly, when there are any. */
    readonly exact?: readonly string[];
    readonly builtIn?: true;
  };
}[] {
  return entities.map((entity) => ({
    name: `${name}${entity.key.charAt(0).toUpperCase()}${entity.key.slice(1)}`,
    entity: `${name.charAt(0).toUpperCase()}${name.slice(1)}${entity.name}`,
    table: `${tablePrefixOf(name)}_${entity.table}`,
    fields: [
      ...entity.fields.map(({ name: field, kind, unique, primary }) => ({
        name: field,
        kind,
        unique,
        primary,
      })),
      ...entity.relations.map(({ field, kind }) => ({
        name: field,
        kind,
        unique: false,
        primary: false,
      })),
    ],
    methods: [],
    imported: {
      service: name,
      package: packageName,
      version,
      key: entity.key,
      columns: [
        ...entity.fields.map((field) => field.column),
        ...entity.relations.flatMap((relation) =>
          relation.column === undefined ? [] : [relation.column],
        ),
      ],
      ...exactColumnsOf(entity),
      ...(isBuiltInPackage(packageName) ? { builtIn: true as const } : {}),
    },
  }));
}

/** The columns of an entity that MySQL compares exactly, or nothing when it has none. */
function exactColumnsOf({ fields }: ExportEntity): { readonly exact?: readonly string[] } {
  const exact = fields.filter((field) => field.exact === true).map((field) => field.column);
  return exact.length === 0 ? {} : { exact };
}

/**
 * The prefix of a service name on a table: `cardPayments` → `card_payments`.
 * @param name - The application's service name.
 * @returns The snake-case prefix, without the joining underscore.
 * @experimental
 */
export function tablePrefixOf(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/** The entity's record under the import's prefix, with each relation returning its target's instance. */
function prefixedRuntime(
  runtime: EntityRuntime,
  name: string,
  instances: ReadonlyMap<object, object>,
): EntityRuntime {
  const fields = Object.fromEntries(
    Object.entries(runtime.fields).map(([field, entry]) => [
      field,
      typeof entry === "function" ? retargeted(entry as () => object, instances) : entry,
    ]),
  );
  return Object.freeze({
    ...runtime,
    name: `${name.charAt(0).toUpperCase()}${name.slice(1)}${runtime.name}`,
    table: `${tablePrefixOf(name)}_${runtime.table}`,
    fields: Object.freeze(fields) as EntityRuntime["fields"],
  });
}

/** A relation thunk whose target is the instance of the entity it named. */
function retargeted(thunk: () => object, instances: ReadonlyMap<object, object>): () => object {
  return () => {
    const relation = thunk() as { readonly target?: object };
    const target = relation.target === undefined ? undefined : instances.get(relation.target);
    return target === undefined ? relation : Object.freeze({ ...relation, target });
  };
}
