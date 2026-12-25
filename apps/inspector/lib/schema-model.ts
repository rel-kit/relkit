export type SchemaRecord = Record<string, unknown>;

export type SchemaField = {
  readonly key: string;
  /** The type a value has apart from null, such as `string` or `string | number`. */
  readonly type: string;
  readonly nullable: boolean;
  /** Whether it takes a text that is no literal. */
  readonly takesText: boolean;
  /** Whether the empty text is a value of the field, and not only a blank box. */
  readonly takesEmpty: boolean;
  /** Whether a typed value can be a text or JSON, so that a person has to say which. */
  readonly takesJson: boolean;
  /** The texts among its literals. */
  readonly texts: readonly string[];
  /** The values it is limited to, apart from null. */
  readonly options?: readonly unknown[];
  readonly required: boolean;
  readonly description?: string;
  readonly schema: SchemaRecord;
  readonly defaultValue?: unknown;
};

export function schemaFields(value: unknown): readonly SchemaField[] {
  const schema = schemaRecord(unwrapSchema(asInputSchema(value)));
  const properties = schemaRecord(schema?.properties);
  if (!properties) return [];
  const required = new Set(schemaStrings(schema?.required));
  return Object.entries(properties).map(([key, property]) => {
    const propertySchema = schemaRecord(unwrapSchema(property)) ?? {};
    return {
      key,
      ...fieldShape(propertySchema),
      // A field with a default is optional for the caller, even when the decoded schema lists it.
      required: required.has(key) && propertySchema.default === undefined,
      ...(schemaText(propertySchema.description)
        ? { description: schemaText(propertySchema.description) }
        : {}),
      schema: propertySchema,
      ...(propertySchema.default === undefined ? {} : { defaultValue: propertySchema.default }),
    };
  });
}

/** The properties a caller must send: listed as required and without a default. */
export function requiredKeys(schema: SchemaRecord | undefined): readonly string[] {
  const properties = schemaRecord(schema?.properties);
  return schemaStrings(schema?.required).filter(
    (key) => schemaRecord(unwrapSchema(properties?.[key]))?.default === undefined,
  );
}

/** "required", "optional", or "optional · default <value>" for a field that has a default. */
export function fieldRequirement(field: {
  readonly required: boolean;
  readonly defaultValue?: unknown;
}): string {
  if (field.required) return "required";
  if (field.defaultValue === undefined) return "optional";
  let shown: string;
  try {
    shown = JSON.stringify(field.defaultValue) ?? String(field.defaultValue);
  } catch {
    shown = String(field.defaultValue);
  }
  return `optional · default ${shown}`;
}

/**
 * The schema a caller sends. A node carries the decoded type (`jsonSchema`, where a field with a
 * default is always present) and the input type (`inputJsonSchema`, where it is optional); forms
 * and input contracts use the second.
 */
export function asInputSchema(value: unknown): unknown {
  const schema = schemaRecord(value);
  if (schema?.$relkit === "schema" && schema.inputJsonSchema !== undefined)
    return { ...schema, jsonSchema: schema.inputJsonSchema };
  return value;
}

/**
 * A starting value for a declared schema: an object holding its required properties, each with
 * a value of the right type (its default or first allowed value when it declares one).
 * @param value - A schema node or JSON schema.
 * @returns The template, or `{}` when the schema declares no properties.
 */
export function schemaTemplate(value: unknown): unknown {
  return templateFor(schemaRecord(unwrapSchema(asInputSchema(value))), 0) ?? {};
}

function templateFor(schema: SchemaRecord | undefined, depth: number): unknown {
  if (schema === undefined || depth > 4) return null;
  if (schema.default !== undefined) return schema.default;
  if (schema.const !== undefined) return schema.const;
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
  const branches = Array.isArray(schema.anyOf) ? schema.anyOf : schema.oneOf;
  if (Array.isArray(branches) && branches.length > 0)
    return templateFor(schemaRecord(unwrapSchema(branches[0])), depth + 1);
  const type = schemaType(schema);
  if (type === "string") return "";
  if (type === "number" || type === "integer") return 0;
  if (type === "boolean") return false;
  if (type === "array") return [];
  if (type === "object") {
    const properties = schemaRecord(schema.properties) ?? {};
    return Object.fromEntries(
      schemaStrings(schema.required).flatMap((key) =>
        key in properties
          ? [[key, templateFor(schemaRecord(unwrapSchema(properties[key])), depth + 1)]]
          : [],
      ),
    );
  }
  // A nullable type lists "null" beside the real one: prefer the real one.
  if (type.includes("|")) {
    const real = type.split(" | ").find((part) => part !== "null");
    return real === undefined ? null : templateFor({ ...schema, type: real }, depth + 1);
  }
  return null;
}

export function unwrapSchema(value: unknown): unknown {
  const schema = schemaRecord(value);
  if (schema?.$relkit === "schema" && schema.jsonSchema !== undefined)
    return unwrapSchema(schema.jsonSchema);
  return value;
}

export function schemaRecord(value: unknown): SchemaRecord | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as SchemaRecord)
    : undefined;
}

export function schemaStrings(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function schemaText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function schemaType(value: unknown): string {
  const schema = schemaRecord(unwrapSchema(value));
  const type = schema?.type;
  if (typeof type === "string") return type;
  if (Array.isArray(type) && type.every((item) => typeof item === "string"))
    return type.join(" | ");
  if (schema?.properties !== undefined) return "object";
  if (schema?.items !== undefined) return "array";
  return typeof value;
}

/** Reads what a field accepts from its type, its literals, or the branches of its union. */
function fieldShape(
  schema: SchemaRecord,
): Omit<SchemaField, "key" | "required" | "description" | "schema" | "defaultValue"> {
  const branches = unionBranches(schema, 0);
  const real = branches.filter(({ type, literals }) => type !== "null" && literals?.length !== 0);
  const types = [...new Set(real.map(({ type }) => type))];
  const literals = real.flatMap((branch) => branch.literals ?? []);
  const takesText = real.some((branch) => branch.type === "string" && !branch.literals);
  const isLimited = real.length > 0 && real.every(({ literals }) => literals !== undefined);
  return {
    type: types.length === 0 ? "null" : types.join(" | "),
    nullable: branches.some(({ takesNull }) => takesNull),
    takesText,
    takesEmpty: real.some((branch) => branch.takesEmpty),
    takesJson: takesText && types.length > 1,
    texts: schemaStrings(literals),
    ...(isLimited ? { options: literals } : {}),
  };
}

interface UnionBranch {
  readonly type: string;
  readonly takesNull: boolean;
  readonly takesEmpty: boolean;
  /** The values of a `const` or an `enum`, apart from null. */
  readonly literals?: readonly unknown[];
}

function unionBranches(schema: SchemaRecord, depth: number): readonly UnionBranch[] {
  const union = Array.isArray(schema.anyOf) ? schema.anyOf : schema.oneOf;
  if (Array.isArray(union) && depth < 4)
    return union.flatMap((branch) =>
      unionBranches(schemaRecord(unwrapSchema(branch)) ?? {}, depth + 1),
    );
  if (schema.const !== undefined) return [literalBranch([schema.const])];
  if (Array.isArray(schema.enum)) return [literalBranch(schema.enum)];

  const types = schemaType(schema).split(" | ");
  const isFree = [schema.minLength, schema.pattern, schema.format].every((rule) => !rule);
  return types.map((type) => ({
    type,
    takesNull: type === "null",
    takesEmpty: type === "string" && isFree,
  }));
}

function literalBranch(values: readonly unknown[]): UnionBranch {
  const literals = values.filter((value) => value !== null);
  return {
    type: [...new Set(literals.map((value) => typeof value))].join(" | "),
    takesNull: literals.length < values.length,
    takesEmpty: false,
    literals,
  };
}
