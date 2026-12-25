/** Reads what a person typed in a generated form as the input its schema takes. */
import { schemaFields, type SchemaField } from "./schema-model";

/** What a person types in a box that is read as JSON, though its field also takes text. */
export class JsonText {
  constructor(readonly text: string) {}
}

/**
 * The JSON a box shows, when its field takes text or JSON and holds the second.
 * @param field - The field of the box.
 * @param value - The value the form holds.
 * @returns The JSON, or undefined when the box holds a text, null or nothing.
 */
export function jsonTextOf({ takesJson }: SchemaField, value: unknown): string | undefined {
  if (value instanceof JsonText) return value.text;
  if (!takesJson || value === undefined || value === null || typeof value === "string")
    return undefined;
  return JSON.stringify(value);
}

/** The value a form holds after an edit: JSON stays JSON, and a cleared text is no value. */
export function typedValue(field: SchemaField, current: unknown, text: string): unknown {
  if (jsonTextOf(field, current) !== undefined) return new JsonText(text);
  return text === "" ? undefined : text;
}

/**
 * Builds the input a form sends. A field without a value, or a blank box whose field takes no
 * text, is missing; null and the empty text are values.
 */
export function schemaInput(
  schema: unknown,
  values: Readonly<Record<string, unknown>>,
): { readonly value?: unknown; readonly errors: readonly string[] } {
  const errors: string[] = [];
  const entries: [string, unknown][] = [];
  for (const field of schemaFields(schema)) {
    const value = values[field.key];
    if (isMissing(field, value)) {
      if (field.required) errors.push(`${field.key} is required.`);
      continue;
    }

    const read = value instanceof JsonText ? parsed(value.text) : converted(field, value);
    if (read === undefined) errors.push(`${field.key} is not valid JSON.`);
    else entries.push([field.key, read]);
  }
  return errors.length > 0 ? { errors } : { value: Object.fromEntries(entries), errors };
}

function isMissing(field: SchemaField, value: unknown): boolean {
  if (value instanceof JsonText) return value.text.trim() === "";
  return value === undefined || (value === "" && !isText(field, value));
}

/** Whether the field takes the typed text as it is. */
function isText({ takesText, texts }: SchemaField, value: string): boolean {
  return takesText || texts.includes(value);
}

function converted(field: SchemaField, value: unknown): unknown {
  if (typeof value !== "string" || isText(field, value)) return value;
  if (field.type === "number" || field.type === "integer") return Number(value);
  if (field.type === "boolean") return value === "true";
  const json = parsed(value);
  return json === undefined ? value : json;
}

/** The parsed JSON, or undefined, which no JSON gives, when it does not parse. */
function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
