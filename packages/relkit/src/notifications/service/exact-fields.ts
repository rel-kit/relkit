/** An object schema that refuses a field it does not name, where leaving it out in silence would hide
 * a caller's mistake about whom it acts for. */
import { getSchemaMetadata } from "../../schema/schema-metadata.js";
import { createSchema, issue, runSchema, type Schema } from "../../schema/standard-schema.js";

/**
 * Makes an object schema refuse every other field.
 * @typeParam Input - What the schema takes.
 * @typeParam Output - What it gives.
 * @param schema - The object schema.
 * @param fields - Its fields.
 * @returns The schema, which reports the first other field by name and never its value.
 */
export function exactFields<Input, Output>(
  schema: Schema<Input, Output>,
  fields: readonly (keyof Input & string)[],
): Schema<Input, Output> {
  return createSchema((value, path) => {
    const named = typeof value === "object" && value !== null ? Object.keys(value) : [];
    const other = named.find((field) => !(fields as readonly string[]).includes(field));
    return other === undefined
      ? runSchema(schema, value, path)
      : issue("This field is not accepted", [...path, other]);
  }, getSchemaMetadata(schema));
}
