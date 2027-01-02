/** The type of the flat `constants` a handler reads, for the constants descriptors of a compilation. */
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { isRecord } from "./normalize-utils.js";
import type { DescriptorTypeOf } from "./context-registry-types.js";

/**
 * Renders the flat constants type: every key that one descriptor has. A key that two descriptors
 * have is left out, since a flat read of it fails; `constants.<service>.<name>` reads each of them.
 * @param constants - Constants descriptors, in the order they are rendered.
 * @param typeOf - Renders a descriptor's type.
 * @returns A type expression; undefined without a constants descriptor.
 */
export function flatConstantsType(
  constants: readonly ExtractedDescriptor[],
  typeOf: DescriptorTypeOf,
): string | undefined {
  if (constants.length === 0) return undefined;
  const shared = sharedKeys(constants);
  // `relkit` does not export `ResolvedConstants`, so this type is `any` there and a shared key would
  // type-check. `relkit/app` exports it. An application without shared keys keeps the looser type it
  // has: the exact one could reject code that runs today.
  const module = shared.size === 0 ? "relkit" : "relkit/app";
  return constants
    .map((entry) => {
      const resolved = `import("${module}").ResolvedConstants<${typeOf(entry)}>`;
      const omitted = keysOf(entry).filter((key) => shared.has(key));
      return omitted.length === 0
        ? resolved
        : `Omit<${resolved}, ${omitted.map((key) => JSON.stringify(key)).join(" | ")}>`;
    })
    .join(" & ");
}

/** The keys that definitions in different places have. */
function sharedKeys(constants: readonly ExtractedDescriptor[]): ReadonlySet<string> {
  const places = new Map<string, string>();
  const shared = new Set<string>();
  for (const entry of constants) {
    // A service that exports a constants file again gives the same definition at the same place.
    const place = `${entry.source.file}:${entry.source.line}:${entry.source.column}`;
    for (const key of keysOf(entry)) {
      const first = places.get(key);
      if (first === undefined) places.set(key, place);
      else if (first !== place) shared.add(key);
    }
  }
  return shared;
}

/** The keys of one constants descriptor. */
function keysOf(entry: ExtractedDescriptor): readonly string[] {
  const { metadata } = entry.descriptor;
  return isRecord(metadata) && isRecord(metadata.values) ? Object.keys(metadata.values) : [];
}
