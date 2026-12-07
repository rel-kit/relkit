/** 0.2: entities from `getAuthTables`, by the mapping rules of design decision 10 (a hand-run generator). */
import { EntitySchema } from "@mikro-orm/core";

type Field = { type: unknown; required?: boolean; unique?: boolean; index?: boolean; bigint?: boolean; fieldName?: string; references?: { model: string; field: string; onDelete?: string } };
type Table = { modelName: string; fields: Record<string, Field>; indexes?: readonly { fields: readonly string[]; unique?: boolean; name?: string }[] };

const entityName = (model: string) => `Auth${model[0]!.toUpperCase()}${model.slice(1)}`;

/** The column type of one Better Auth field; throws like `RELKIT_AUTH_FIELD_UNSUPPORTED` would. */
export const columnOf = (table: string, name: string, field: Field) => {
  const t = field.type;
  if (Array.isArray(t)) return { type: "string", enum: true, items: t };
  switch (t) {
    case "string": return { type: "string" };
    case "number": return field.bigint ? { type: "bigint" } : { type: "integer" };
    case "boolean": return { type: "boolean" };
    case "date": return { type: "datetime" };
    case "json": return { type: "json" };
    case "string[]": case "number[]": return { type: "json" };
    default: throw new Error(`RELKIT_AUTH_FIELD_UNSUPPORTED ${table}.${name}: ${String(t)}`);
  }
};

/**
 * @param tables - `getAuthTables(options)`.
 * @param numericIds - `advanced.database.generateId: "serial"`.
 * @returns One EntitySchema per table, keyed by Better Auth model name.
 */
export const authEntities = (tables: Record<string, Table>, numericIds = false) => {
  const out: Record<string, EntitySchema> = {};
  for (const [key, table] of Object.entries(tables)) {
    const properties: Record<string, unknown> = {
      id: numericIds ? { type: "integer", primary: true, autoincrement: true } : { type: "string", primary: true },
    };
    for (const [name, field] of Object.entries(table.fields)) {
      const column = columnOf(key, name, field);
      const base = { ...column, fieldName: field.fieldName ?? name, nullable: field.required === false, unique: field.unique === true, index: field.index === true };
      properties[name] = field.references
        ? { kind: "m:1", entity: () => out[tables[field.references.model]!.modelName], mapToPk: true, fieldName: base.fieldName, nullable: base.nullable, deleteRule: field.references.onDelete ?? "cascade", index: base.index }
        : base;
    }
    const uniques = (table.indexes ?? []).filter((index) => index.unique).map((index) => ({ properties: [...index.fields], name: index.name }));
    const indexes = (table.indexes ?? []).filter((index) => !index.unique).map((index) => ({ properties: [...index.fields], name: index.name }));
    out[table.modelName] = new EntitySchema({ name: entityName(table.modelName), tableName: table.modelName, properties, uniques, indexes } as never);
  }
  return out;
};
