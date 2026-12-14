import { getJsonSchema, type JsonSchema, type StandardSchemaV1 } from "../schema/index.js";
import { canCarryStandardSchema } from "../contracts/index.js";

const schemaCache = new WeakMap<object, JsonSchema | null>();
const JSON_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

/** Request sources whose values arrive as text and may be decoded to numbers and booleans. */
const TEXT_SOURCES: readonly string[] = ["path", "path-segments", "query", "header", "cookie"];

/** Decode inferred request strings using the target input's JSON Schema.
 * @param value - Value to validate or project.
 * @param route - Route descriptor controlling request mapping.
 * @param target - Target descriptor or validated request source.
 * @param mapping - The route's request mapping; when given, only values read from the path,
 *   query, headers and cookies are decoded, and JSON body values are kept as sent.
 * @returns Converted numbers/booleans, while explicit request mappings remain unchanged; an
 *   `http.override` route is decoded as inferred, its mapping naming each field's source.
 * @example
 * import { s } from "relkit/schema";
 * const target = { input: s.object({ page: s.number(), active: s.boolean() }) };
 * const input = decodeInferredInput({ page: "2", active: "true" }, {}, target);
 * // input is { page: 2, active: true }.
 */
export function decodeInferredInput(
  value: unknown,
  route: unknown,
  target: unknown,
  mapping?: unknown,
): unknown {
  if (!isRecord(route) || !inferredRequest(route.request)) return value;
  if (!isRecord(target) || !isSchema(target.input)) return value;
  const schema = projectedSchema(target.input);
  if (schema === undefined) return value;
  return mapping === undefined ? decodeValue(value, schema) : decodeMapped(value, schema, mapping);
}

/** Whether a route's input is inferred: it declares no `request`, or an `http.override` of some fields.
 * @param request - The route's declared request.
 * @returns True when the route's text sources are decoded by the target's schema.
 */
function inferredRequest(request: unknown): boolean {
  return request === undefined || (isRecord(request) && request.kind === "override");
}

/** Follows the request mapping and decodes only values its text sources produced.
 * @param value - Mapped value at this node.
 * @param schema - JSON Schema of the value at this node.
 * @param node - Serialized mapping node that produced the value.
 * @returns The value with text-sourced scalars decoded and body values unchanged.
 */
function decodeMapped(value: unknown, schema: unknown, node: unknown): unknown {
  if (!isRecord(node) || typeof node.kind !== "string") return value;
  if (TEXT_SOURCES.includes(node.kind)) return decodeValue(value, schema);
  if (node.kind === "optional" || node.kind === "default" || node.kind === "transform")
    return decodeMapped(value, schema, node.value);
  if ((node.kind !== "input" && node.kind !== "nested") || !isRecord(node.fields)) return value;
  if (!isRecord(value) || !isRecord(schema)) return value;
  const fields = node.fields;
  // An optional or nullable object projects as a union; its object variant names the fields.
  const variants = [schema, ...[schema.anyOf, schema.oneOf].filter(Array.isArray).flat()];
  const object = variants.find((variant) => isRecord(variant) && isRecord(variant.properties));
  const properties = isRecord(object) && isRecord(object.properties) ? object.properties : {};
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      key,
      Object.hasOwn(fields, key) ? decodeMapped(entry, properties[key], fields[key]) : entry,
    ]),
  );
}

/** Cache a schema's JSON Schema projection by schema identity.
 * @param schema - Schema used to validate or infer the value.
 * @returns The supported projection, or undefined when projection is unavailable.
 */
function projectedSchema(schema: StandardSchemaV1): JsonSchema | undefined {
  const cached = schemaCache.get(schema);
  if (cached !== undefined) return cached ?? undefined;
  const result = getJsonSchema(schema);
  const projected = result.ok ? result.schema : null;
  schemaCache.set(schema, projected);
  return projected ?? undefined;
}

/** Recursively decode strict number and boolean strings for a JSON Schema.
 * @param value - Value to validate or project.
 * @param schema - Schema used to validate or infer the value.
 * @returns The decoded value, retaining strings not accepted by the target type.
 */
function decodeValue(value: unknown, schema: unknown): unknown {
  if (!isRecord(schema)) return value;
  const variants = Array.isArray(schema.anyOf)
    ? schema.anyOf
    : Array.isArray(schema.oneOf)
      ? schema.oneOf
      : undefined;
  if (variants !== undefined) {
    if (variants.some((variant) => acceptsType(value, variant))) return value;
    for (const variant of variants) {
      const decoded = decodeValue(value, variant);
      if (decoded !== value) return decoded;
    }
    return value;
  }
  const properties = schema.properties;
  if (schema.type === "object" && isRecord(value) && isRecord(properties)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, decodeValue(entry, properties[key])]),
    );
  }
  if (schema.type === "array" && Array.isArray(value)) {
    return value.map((entry) => decodeValue(entry, schema.items));
  }
  if (typeof value !== "string") return value;
  const expected = schema.type ?? typeof schema.const;
  if ((expected === "number" || expected === "integer") && JSON_NUMBER.test(value)) {
    const decoded = Number(value);
    if (Number.isFinite(decoded) && (expected !== "integer" || Number.isInteger(decoded)))
      return decoded;
  }
  if (expected === "boolean" && (value === "true" || value === "false")) return value === "true";
  return value;
}

/** Check whether a value already satisfies a JSON Schema primitive type.
 * @param value - Value to validate or project.
 * @param schema - Schema used to validate or infer the value.
 * @returns Whether the value needs no coercion for this variant.
 */
function acceptsType(value: unknown, schema: unknown): boolean {
  if (!isRecord(schema)) return false;
  if (schema.type === "integer") return typeof value === "number" && Number.isInteger(value);
  if (schema.type === "number") return typeof value === "number" && Number.isFinite(value);
  if (schema.type === "array") return Array.isArray(value);
  if (schema.type === "object") return isRecord(value);
  return typeof schema.type === "string" && typeof value === schema.type;
}

/** Recognize a Standard Schema v1 descriptor at the RPC boundary.
 * @param value - Value to validate or project.
 * @returns Whether the value exposes the supported Standard Schema marker.
 */
function isSchema(value: unknown): value is StandardSchemaV1 {
  return (
    canCarryStandardSchema(value) &&
    isRecord(value["~standard"]) &&
    value["~standard"].version === 1 &&
    typeof value["~standard"].validate === "function"
  );
}

/** Check whether a value is a non-null object suitable for field inspection.
 * @param value - Value to validate or project.
 * @returns Whether object fields can be inspected.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
