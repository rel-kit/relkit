/**
 * Says what is wrong with a refused value without showing it: the path, the type the schema expects
 * and the kind of value received. The schema library's own words can quote the value, so they are
 * left out.
 */
import {
  getJsonSchema,
  isJsonSchemaAvailable,
  type JsonSchema,
  type StandardIssue,
  type StandardSchemaV1,
} from "../schema/index.js";

/** Findings beyond this count are only counted. */
const MOST_FINDINGS = 10;

/** A chain of references longer than this is a cycle. */
const DEEPEST_REFERENCE = 8;

type PathKey = string | number;

/** Where a path leads in the schema, and its keys that are safe to show. */
interface SchemaPlace {
  readonly names: readonly PathKey[];
  readonly node: JsonSchema | undefined;
}

/**
 * Describes each issue of a refused value.
 * @param schema - The schema that refused the value.
 * @param value - The refused value; only its kinds are read.
 * @param issues - The issues of the schema.
 * @returns One line per issue, and a last line that counts the ones left out.
 */
export function valueFindings(
  schema: StandardSchemaV1,
  value: unknown,
  issues: readonly StandardIssue[],
): readonly string[] {
  const projected = getJsonSchema(schema, { direction: "output" });
  const root = isJsonSchemaAvailable(projected) ? projected.schema : undefined;
  const lines = issues
    .slice(0, MOST_FINDINGS)
    .map(({ path }) => finding(root, value, (path ?? []).map(pathKey)));
  const more = issues.length - lines.length;

  return more > 0 ? [...lines, `and ${more} more`] : lines;
}

function finding(root: JsonSchema | undefined, value: unknown, path: readonly PathKey[]): string {
  const { names, node } = placeOf(root, path);
  const name = names.length === 0 ? "the value" : names.join(".");
  const refused = valueAt(value, path);
  const received = kindOf(refused);
  const types = root === undefined || node === undefined ? [] : typeNames(root, node);

  return types.length === 0 || types.some((type) => isOfType(refused, type))
    ? `${name}: received ${received}, which a rule of the schema refuses`
    : `${name}: expected ${types.join(" or ")}, received ${received}`;
}

function pathKey(part: NonNullable<StandardIssue["path"]>[number]): PathKey {
  // A validator of the application can break its own type.
  const key = typeof part === "object" && part !== null ? part.key : part;

  return typeof key === "number" ? key : String(key);
}

function valueAt(value: unknown, path: readonly PathKey[]): unknown {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }

    // An accessor of the application is not run for a log line.
    current = Object.getOwnPropertyDescriptor(current, key)?.value;
  }

  return current;
}

function kindOf(value: unknown): string {
  if (value === undefined) {
    return "nothing";
  } else if (value === null) {
    return "null";
  }

  return Array.isArray(value) ? "array" : typeof value;
}

function isOfType(value: unknown, type: string): boolean {
  return type === kindOf(value) || (type === "integer" && Number.isInteger(value));
}

/** A key the schema does not declare, such as one of a record, is data of the request. */
function placeOf(root: JsonSchema | undefined, path: readonly PathKey[]): SchemaPlace {
  const names: PathKey[] = [];
  let node = root;
  for (const key of path) {
    const parents = root === undefined || node === undefined ? [] : variants(root, node);
    const declared = parents.map((parent) => propertyOf(parent, key)).find(isSchema);
    names.push(declared !== undefined || typeof key === "number" ? key : "[key]");
    node = declared ?? parents.map((parent) => elementOf(parent, key)).find(isSchema);
  }

  return { names, node };
}

function propertyOf({ properties }: JsonSchema, key: PathKey): unknown {
  return isSchema(properties) && Object.hasOwn(properties, key) ? properties[key] : undefined;
}

function elementOf({ prefixItems, items, additionalProperties }: JsonSchema, key: PathKey) {
  const position = Array.isArray(prefixItems) ? prefixItems[Number(key)] : undefined;

  return [position, items, additionalProperties].find(isSchema);
}

function typeNames(root: JsonSchema, node: JsonSchema): readonly string[] {
  return [...new Set(variants(root, node).flatMap(ownTypes))];
}

function ownTypes({ const: only, enum: choices, type, format }: JsonSchema): readonly string[] {
  if (only !== undefined) {
    return [JSON.stringify(only)];
  } else if (Array.isArray(choices)) {
    return choices.map((choice) => JSON.stringify(choice));
  } else if (typeof type === "string") {
    return [typeof format === "string" ? `${type} (${format})` : type];
  }

  return Array.isArray(type) ? type : [];
}

/** The schema with every alternative it allows, each once: a schema can name itself. */
function variants(root: JsonSchema, node: JsonSchema): readonly JsonSchema[] {
  const found = new Set([resolve(root, node)]);
  // A set visits what is added while it is read.
  for (const { anyOf, oneOf } of found) {
    for (const alternative of [anyOf, oneOf].flat().filter(isSchema)) {
      found.add(resolve(root, alternative));
    }
  }

  return [...found];
}

/** Follows references inside the document, such as `#/$defs/Order`. */
function resolve(root: JsonSchema, node: JsonSchema, depth = 0): JsonSchema {
  const { $ref: reference } = node;
  if (typeof reference !== "string" || !reference.startsWith("#") || depth > DEEPEST_REFERENCE) {
    return node;
  }

  let target: unknown = root;
  for (const part of reference.split("/").slice(1)) {
    target = isSchema(target)
      ? target[part.replaceAll("~1", "/").replaceAll("~0", "~")]
      : undefined;
  }

  return isSchema(target) ? resolve(root, target, depth + 1) : node;
}

function isSchema(value: unknown): value is JsonSchema {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
