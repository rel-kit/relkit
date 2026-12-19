/** Readers for service capabilities: the capability kind, its detail line and database tables or entities. */
import type { GraphNode } from "./graph-model";
import { meta, record, records, text } from "./graph-node-meta-values";
import { entityOwner } from "./imported-service";

export interface ColumnSpec {
  readonly name: string;
  readonly dataType: string;
  readonly notNull: boolean;
  readonly primaryKey: boolean;
  readonly unique: boolean;
  readonly hasDefault: boolean;
}

export interface TableSpec {
  readonly name: string;
  readonly databaseName: string;
  readonly columns: readonly ColumnSpec[];
  readonly selectors: readonly (readonly string[])[];
  /** The import that owns the entity; the application only reads it. */
  readonly owner?: { readonly service: string; readonly package: string };
}

export function capabilityKind(node: GraphNode): string | undefined {
  return text(record(meta(node).capability)?.kind);
}

export function capabilityDetail(node: GraphNode): string | undefined {
  const capability = record(meta(node).capability);
  if (capability === undefined) return undefined;
  if (capability.kind === "database" && "entities" in capability) {
    const entities = databaseTables(node).length;
    return `${text(capability.connection) ?? "default"} · ${entities} ${entities === 1 ? "entity" : "entities"}`;
  }
  if (capability.kind === "better-auth") return text(capability.basePath) ?? "better-auth";
  return text(capability.kind);
}

export function databaseTables(node: GraphNode): readonly TableSpec[] {
  const capability = record(meta(node).capability);
  return capability?.kind === "database" && "entities" in capability
    ? entityTables(capability)
    : [];
}

/**
 * The entities of a `relkit/database` service as tables: the entity name, its table and its
 * plain fields and `belongsTo` relations; `hasMany` relations hold no column.
 */
function entityTables(capability: Readonly<Record<string, unknown>>): readonly TableSpec[] {
  return records(capability.entities).flatMap((entity) => {
    // Keyed by repository name, which `uses-table` edges name.
    const name = text(entity.name) ?? text(entity.entity);
    if (name === undefined) return [];
    return [
      {
        name,
        databaseName: text(entity.table) ?? name,
        columns: records(entity.fields).flatMap((field) => {
          const fieldName = text(field.name);
          const kind = text(field.kind) ?? "unknown";
          if (fieldName === undefined || kind === "hasMany") return [];
          return [
            {
              name: fieldName,
              dataType: kind === "belongsTo" ? "relation" : kind,
              notNull: field.primary === true,
              primaryKey: field.primary === true,
              unique: field.unique === true,
              hasDefault: false,
            },
          ];
        }),
        selectors: [],
        ...(entityOwner(entity) === undefined ? {} : { owner: entityOwner(entity)! }),
      },
    ];
  });
}
