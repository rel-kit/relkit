/**
 * Gives a route that names its target (`defineRoutes`, design D8) the function value an import gives,
 * so route inference, the HTTP checks, the graph and the manifest see the same route either way. It
 * runs once identities are resolved and before route contracts are inferred, which read the target's
 * schemas. A name no function has is reported and stays a reference to itself. A stream format is
 * compared with the function's output here, since the route was defined before the function was
 * bound.
 */
import { add } from "./normalize-pass-utils.js";
import { declaredErrorValues, indexByName, named } from "./normalize-name-index.js";
import { isRecord } from "./normalize-utils.js";
import {
  NORMALIZE_CODES,
  type NormalizedDescriptor,
  type NormalizationWork,
} from "./normalize-types.js";

/**
 * Resolves the named target of each route in the descriptors.
 * @param work - Normalization state, for diagnostics.
 * @param descriptors - Descriptors with resolved identities.
 * @returns The descriptors, a route with a named target given a new value.
 */
export function resolveRouteTargetNames(
  work: NormalizationWork,
  descriptors: readonly NormalizedDescriptor[],
): NormalizedDescriptor[] {
  if (!descriptors.some(hasTargetName)) return [...descriptors];
  const index = indexByName(descriptors);
  return descriptors.map((descriptor) => {
    if (!hasTargetName(descriptor)) return descriptor;
    const value = { ...(descriptor.value as Record<string, unknown>) } as Record<
      string,
      unknown
    > & {
      targetName: string;
    };
    const fn = named(index, "function", value.targetName);
    if (fn === undefined || !isRecord(fn.value)) {
      value.target = { ref: { kind: "function", id: value.targetName } };
      add(
        work,
        descriptor,
        NORMALIZE_CODES.missingTarget,
        `This route names function "${value.targetName}", which no function has.`,
      );
      return { ...descriptor, value };
    }
    const target: Record<string, unknown> = { ...fn.value, ref: { kind: "function", id: fn.id } };
    // The function's errors listed by name resolve later; the route's responses are inferred first.
    if (Array.isArray(fn.value.declaredErrors))
      target.errors = declaredErrorValues(index, fn.value.declaredErrors);
    value.target = target;
    if (value.stream !== undefined && !isStreamOutput(fn.value.output))
      add(
        work,
        descriptor,
        NORMALIZE_CODES.response,
        `This route streams, but "${value.targetName}" does not return streamOf(...).`,
      );
    return { ...descriptor, value };
  });
}

/** Whether a route keeps its target as a name. */
function hasTargetName(descriptor: NormalizedDescriptor): boolean {
  return (
    descriptor.kind === "route" &&
    isRecord(descriptor.value) &&
    typeof descriptor.value.targetName === "string"
  );
}

/**
 * Whether an output schema is a `streamOf` schema, as `isStreamOutputSchema` reads it. A function
 * loaded for the check holds a schema snapshot, which keeps the marker in its JSON Schema.
 */
function isStreamOutput(output: unknown): boolean {
  if (!isRecord(output)) return false;
  if (output.kind === "stream") return true;
  return (
    output.$relkit === "schema" &&
    isRecord(output.jsonSchema) &&
    output.jsonSchema.kind === "stream"
  );
}
