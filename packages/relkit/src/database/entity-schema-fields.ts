/**
 * One Standard Schema per entity field, built with RelKit's schema core so each converts to JSON
 * Schema. A row field takes what a query returns; an insert or update field also takes an ISO 8601
 * string for a datetime and gives a `Date`, since JSON has no date type. Optional and nullable
 * fields say so in their metadata, which the object schema reads for its `required` list.
 */
import { createSchema, issue } from "../schema/standard-schema.js";
import type { Schema } from "../schema/standard-schema.types.js";
import type { FieldSpec } from "./fields.types.js";

/** Which payload a field schema validates. */
export type FieldMode = "row" | "insert" | "update";

/** The JSON Schema of a field's value, without `null`. */
type JsonSchemaRecord = {
  readonly [key: string]: string | number | boolean | readonly string[] | JsonSchemaRecord;
};

/**
 * The JSON Schema of one field kind.
 * @param spec - The field.
 * @returns Its JSON Schema.
 */
function jsonOf(spec: FieldSpec): JsonSchemaRecord {
  switch (spec.kind) {
    case "integer":
    case "bigint":
      return { type: "integer" };
    case "float":
      return { type: "number" };
    case "boolean":
      return { type: "boolean" };
    case "datetime":
      return { type: "string", format: "date-time" };
    case "date":
      return { type: "string", format: "date" };
    case "uuid":
      return { type: "string", format: "uuid" };
    case "objectId":
      return { type: "string", pattern: "^[0-9a-f]{24}$" };
    case "json":
      return {};
    case "vector":
      return {
        type: "array",
        items: { type: "number" },
        minItems: spec.dimensions ?? 0,
        maxItems: spec.dimensions ?? 0,
      };
    case "enum":
      return { type: "string", enum: [...(spec.values ?? [])] };
    default:
      return spec.length === undefined
        ? { type: "string" }
        : { type: "string", maxLength: spec.length };
  }
}

/** A field value as validation sees it. */
type FieldInput = string | number | bigint | boolean | Date | null | undefined | object;

/**
 * Validates one value of a field kind.
 * @param spec - The field.
 * @param mode - The payload.
 * @param value - The value.
 * @returns The value, a `Date` for an ISO string in an insert or update, or a failure message.
 */
function check(
  spec: FieldSpec,
  mode: FieldMode,
  value: FieldInput,
): { readonly value: FieldInput } | string {
  switch (spec.kind) {
    case "integer":
      return Number.isInteger(value) ? { value } : "Expected an integer";
    case "bigint":
      return typeof value === "bigint" || Number.isInteger(value)
        ? { value }
        : "Expected an integer";
    case "float":
      return typeof value === "number" && Number.isFinite(value) ? { value } : "Expected a number";
    case "boolean":
      return typeof value === "boolean" ? { value } : "Expected a boolean";
    case "datetime":
      return dateValue(mode, value);
    case "json":
      return { value };
    case "vector":
      return Array.isArray(value) &&
        value.length === spec.dimensions &&
        value.every((item) => typeof item === "number" && Number.isFinite(item))
        ? { value }
        : `Expected ${spec.dimensions} numbers`;
    case "enum":
      return typeof value === "string" && (spec.values ?? []).includes(value)
        ? { value }
        : `Expected one of ${(spec.values ?? []).join(", ")}`;
    default:
      if (typeof value !== "string") return "Expected a string";
      return spec.length !== undefined && value.length > spec.length
        ? `Expected at most ${spec.length} characters`
        : { value };
  }
}

/**
 * A datetime: a `Date`, or in an insert or update an ISO 8601 string turned into one.
 * @param mode - The payload.
 * @param value - The value.
 * @returns The `Date`, or a failure message.
 */
function dateValue(mode: FieldMode, value: FieldInput): { readonly value: Date } | string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return { value };
  if (mode !== "row" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return { value: date };
  }
  return mode === "row" ? "Expected a Date" : "Expected an ISO 8601 date-time";
}

/**
 * Builds the schema of one field.
 * @param spec - The field.
 * @param mode - The payload.
 * @param optional - Whether the payload may leave it out.
 * @returns The Standard Schema of the field.
 */
export function fieldSchema(
  spec: FieldSpec,
  mode: FieldMode,
  optional: boolean,
): Schema<FieldInput, FieldInput> {
  const json = jsonOf(spec);
  const projection = () => (spec.nullable ? { anyOf: [json, { type: "null" }] } : json);
  return createSchema<FieldInput, FieldInput>(
    (value, path) => {
      if (value === undefined && optional) return { value: undefined };
      if (value === null && spec.nullable) return { value: null };
      const result = check(spec, mode, value as FieldInput);
      return typeof result === "string" ? issue(result, path) : { value: result.value };
    },
    {
      jsonSchema: projection,
      inputJsonSchema: projection,
      outputJsonSchema: projection,
      optional,
      inputOptional: optional,
      outputOptional: optional,
    },
  ) as Schema<FieldInput, FieldInput>;
}
