/**
 * An entity as an export's contract records it (design D13, Labs): its name and table, each field
 * with its kind and flags, its indexes and unique keys, and each relation with the entity it names.
 * The library build reads it from each file in an exported service's `entities/` folder.
 */
import { entityRuntimeOf } from "./define-entity.js";
import type { AnyField } from "./fields.types.js";

/**
 * One entity of an export, without the key its database service registers it under.
 * @experimental
 */
export interface EntityDescription {
  readonly name: string;
  readonly table: string;
  readonly fields: readonly {
    readonly name: string;
    readonly kind: string;
    readonly nullable: boolean;
    readonly unique: boolean;
    readonly primary: boolean;
    readonly index: boolean;
    /** Its column, as the migration snapshot names it. */
    readonly column: string;
    /** Whether MySQL compares it exactly, which only an entity RelKit ships asks for. */
    readonly exact?: true;
  }[];
  readonly indexes: readonly (readonly string[])[];
  readonly uniques: readonly (readonly string[])[];
  readonly relations: readonly {
    readonly field: string;
    readonly kind: string;
    readonly target: string;
    /** A `belongsTo` relation's foreign-key column, as the migration snapshot names it. */
    readonly column?: string;
  }[];
}

/**
 * Describes an entity for a contract.
 * @param entity - A value returned by `defineEntity`.
 * @returns Its description; a relation's target is the name of the entity it returns.
 * @throws TypeError when the value is not an entity.
 * @experimental
 */
export function describeEntity(entity: object): EntityDescription {
  const runtime = entityRuntimeOf(entity);
  const fields: EntityDescription["fields"][number][] = [];
  const relations: EntityDescription["relations"][number][] = [];
  for (const [name, entry] of Object.entries(runtime.fields)) {
    if (typeof entry === "function") {
      const relation = (entry as () => { relation: string; target: object; column?: string })();
      relations.push({
        field: name,
        kind: relation.relation,
        target: entityRuntimeOf(relation.target).name,
        // MikroORM names the key column after the field and the target's `id` key.
        ...(relation.relation === "belongsTo"
          ? {
              column:
                relation.column ??
                (runtime.columns === "preserve" ? name : `${snakeCase(name)}_id`),
            }
          : {}),
      });
      continue;
    }
    const spec = (entry as AnyField).spec;
    fields.push({
      name,
      kind: spec.kind,
      nullable: spec.nullable,
      unique: spec.unique,
      primary: spec.primary,
      index: spec.index,
      column: spec.column ?? (runtime.columns === "preserve" ? name : snakeCase(name)),
      ...(spec.exact === undefined ? {} : { exact: spec.exact }),
    });
  }
  return {
    name: runtime.name,
    table: runtime.table,
    fields,
    indexes: runtime.indexes.map((index) => [...index]),
    uniques: runtime.uniques.map((key) => [...key]),
    relations,
  };
}

/** A field name in MikroORM's default snake case. */
function snakeCase(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/gu, "$1_$2").toLowerCase();
}
