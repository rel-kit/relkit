/**
 * The database services of the application graph, for the Database page: each service with the
 * entry it opens from and its entities (repository, entity, table, fields and `extend` methods).
 * The graph holds no connection value, so none is shown.
 */
import type { InspectorObject } from "./api-types";
import { entityOwner } from "./imported-service";

/** One field of an entity. */
export interface DatabaseField {
  readonly name: string;
  readonly kind: string;
  readonly primary: boolean;
  readonly unique: boolean;
}

/** One entity. */
export interface DatabaseEntity {
  readonly repository: string;
  readonly entity: string;
  readonly table: string;
  readonly fields: readonly DatabaseField[];
  readonly methods: readonly string[];
  /** The import that owns it; the application only reads such an entity. */
  readonly owner?: { readonly service: string; readonly package: string };
}

/** One database service. */
export interface DatabaseServiceView {
  readonly id: string;
  readonly entry: string;
  readonly module: "relkit/database";
  readonly entities: readonly DatabaseEntity[];
}

const record = (value: unknown): Readonly<Record<string, unknown>> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : {};
const records = (value: unknown) => (Array.isArray(value) ? value.map(record) : []);
const text = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);

/**
 * The database services among the graph's nodes.
 * @param nodes - The graph's nodes.
 * @returns One view per service, in graph order.
 */
export function databaseServices(
  nodes: readonly InspectorObject[],
): readonly DatabaseServiceView[] {
  return nodes.flatMap((node): DatabaseServiceView[] => {
    const capability = record(node.capability ?? record(node.meta).capability);
    if (capability.kind !== "database") return [];
    const id = text(node.id);
    const entry = text(capability.connection, "default");
    return [
      {
        id,
        entry,
        module: "relkit/database" as const,
        entities: records(capability.entities).map((entity) => ({
          repository: text(entity.name),
          entity: text(entity.entity),
          table: text(entity.table),
          fields: records(entity.fields).map((field) => ({
            name: text(field.name),
            kind: text(field.kind),
            primary: field.primary === true,
            unique: field.unique === true,
          })),
          methods: Array.isArray(entity.methods) ? entity.methods.map((item) => text(item)) : [],
          ...ownerOf(entity),
        })),
      },
    ];
  });
}

/** The import that owns an entity, as an optional field. */
function ownerOf(entity: Readonly<Record<string, unknown>>) {
  const owner = entityOwner(entity);
  return owner === undefined ? {} : { owner };
}
