/** The schema hash written in the header of `auth.entities.ts`, which the stale check compares. */
import { createHash } from "node:crypto";
import type { AuthEntitiesOptions, AuthTable } from "./auth-entities.types.js";

/**
 * The schema hash: the tables and the id rule, in a canonical form, so a config change that alters
 * what is generated changes the hash and nothing else does.
 * @param tables - The tables.
 * @param options - The id rule.
 * @returns Eight hex digits.
 */
export function authSchemaHash(
  tables: Readonly<Record<string, AuthTable>>,
  options: Pick<AuthEntitiesOptions, "numericIds">,
): string {
  const canonical = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(canonical)
      : value !== null && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .filter((key) => typeof Reflect.get(value, key) !== "function")
              .map((key) => [key, canonical(Reflect.get(value, key))]),
          )
        : value;
  const relevant = Object.fromEntries(
    Object.entries(tables).map(([model, table]) => [
      model,
      {
        modelName: table.modelName,
        indexes: table.indexes ?? [],
        fields: Object.fromEntries(
          Object.entries(table.fields).map(([key, field]) => [
            key,
            {
              type: field.type,
              required: field.required !== false,
              unique: field.unique === true,
              index: field.index === true,
              bigint: field.bigint === true,
              fieldName: field.fieldName ?? key,
              references: field.references ?? null,
            },
          ]),
        ),
      },
    ]),
  );
  return createHash("sha256")
    .update(JSON.stringify(canonical({ numericIds: options.numericIds, tables: relevant })))
    .digest("hex")
    .slice(0, 8);
}
