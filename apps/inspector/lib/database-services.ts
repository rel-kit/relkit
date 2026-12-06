/**
 * The database services of the application graph, for the Database page: each service with the
 * entry it opens from and its entities (repository, entity, table, fields and `extend` methods),
 * or a Drizzle service's tables. The graph holds no connection value, so none is shown.
 */
import type { InspectorObject } from "./api-types";

/** One field of an entity. */
export interface DatabaseField {
  readonly name: string;
  readonly kind: string;
  readonly primary: boolean;
  readonly unique: boolean;
}

/** One entity, or a Drizzle table. */
export interface DatabaseEntity {
  readonly repository: string;
  readonly entity: string;
  readonly table: string;
  readonly fields: readonly DatabaseField[];
  readonly methods: readonly string[];
}

/** One database service. */
export interface DatabaseServiceView {
  readonly id: string;
  readonly entry: string;
  readonly module: "relkit/database" | "drizzle";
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
    if (Array.isArray(capability.entities))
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
          })),
        },
      ];
    return [
      {
        id,
        entry,
        module: "drizzle" as const,
        entities: records(capability.tables).map((table) => ({
          repository: text(table.name),
          entity: text(table.name),
          table: text(table.databaseName, text(table.name)),
          fields: records(table.columns).map((column) => ({
            name: text(column.name, text(column.key)),
            kind: text(column.dataType),
            primary: column.primaryKey === true,
            unique: column.unique === true,
          })),
          methods: [],
        })),
      },
    ];
  });
}
