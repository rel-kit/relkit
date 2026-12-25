/** The schema of a notification's `data`: text by name, which a push provider can carry as it is. */
import { createSchema, issue, type Schema } from "../../schema/standard-schema.js";

type TextRecord = Readonly<Record<string, string>>;

export const textRecord: Schema<TextRecord, TextRecord> = createSchema(
  (value, path) => {
    if (value === null || typeof value !== "object" || Array.isArray(value))
      return issue("Expected an object", path);
    const wrong = Object.entries(value).find(([, text]) => typeof text !== "string");
    return wrong === undefined
      ? { value: value as TextRecord }
      : issue("Expected a string", [...path, wrong[0]]);
  },
  { jsonSchema: () => ({ type: "object", additionalProperties: { type: "string" } }) },
);
