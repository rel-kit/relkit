/**
 * Turns a route's `http.override` request into the complete input mapping the rest of the
 * compiler, the graph and the runtime read. Route inference (`normalize-route-inference.ts`) maps
 * every input field as for a route without `request`; the override's fields then replace the
 * inferred ones by key. Path parameters the override reads by name are left out of inference, so
 * a parameter renamed into another field is not reported as missing from the input.
 */
import { isRecord } from "./normalize-utils.js";

/** The serialized override node an `http.override` call produces. */
export interface OverrideRequest {
  readonly kind: "override";
  readonly fields: Readonly<Record<string, unknown>>;
}

/**
 * Recognizes an override request.
 * @param value - The route's declared `request`.
 * @returns Whether the request maps only some of the input's fields.
 */
export function isOverrideRequest(value: unknown): value is OverrideRequest {
  return isRecord(value) && value.kind === "override" && isRecord(value.fields);
}

/**
 * Names the path parameters an override reads, at any depth of its fields.
 * @param override - The route's override request.
 * @returns Names of the path parameters its `http.path` and `http.pathSegments` fields read.
 */
export function overridePathNames(override: OverrideRequest): ReadonlySet<string> {
  const names = new Set<string>();
  const visit = (node: unknown): void => {
    if (!isRecord(node)) return;
    if ((node.kind === "path" || node.kind === "path-segments") && typeof node.name === "string")
      names.add(node.name);
    if (isRecord(node.fields)) Object.values(node.fields).forEach(visit);
    if (node.value !== undefined) visit(node.value);
  };
  Object.values(override.fields).forEach(visit);
  return names;
}

/**
 * Merges an override into the inferred input mapping.
 * @param inferred - The input mapping inference gives the route.
 * @param override - The route's override request.
 * @returns An input mapping whose listed fields are the override's and whose others are inferred.
 */
export function mergeOverride(
  inferred: { readonly fields: Readonly<Record<string, unknown>> },
  override: OverrideRequest,
): { readonly kind: "input"; readonly fields: Readonly<Record<string, unknown>> } {
  return { kind: "input", fields: { ...inferred.fields, ...override.fields } };
}
