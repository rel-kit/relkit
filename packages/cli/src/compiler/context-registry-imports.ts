/**
 * The imported services of the generated registry (design D10 and D18, Labs): each folder whose
 * `service.ts` calls `importService`, with the type of the export it imports. The evaluator marks an
 * import's own snapshot with `metadata.imported`; an application without an import adds nothing.
 */
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { storedIdOf } from "./context-registry-identities.js";
import { importPath } from "./context-registry-paths.js";
import { isRecord } from "./normalize-utils-values.js";

/**
 * Renders `Relkit.ImportedServices`.
 * @param descriptors - Extracted descriptors.
 * @param output - Absolute generated directory, which the type imports are relative to.
 * @param root - Absolute project root.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns The interface's lines, or none without an import.
 * @experimental
 */
export function importRegistry(
  descriptors: readonly ExtractedDescriptor[],
  output: string,
  root: string,
  identities: ReadonlyMap<string, string> = new Map(),
): readonly string[] {
  const imports = descriptors.filter((entry) => {
    const metadata: unknown =
      entry.descriptor.kind === "service" ? entry.descriptor.metadata : undefined;
    return isRecord(metadata) && metadata["imported"] === true;
  });
  if (imports.length === 0) return [];
  return [
    "    interface ImportedServices {",
    ...imports.map(
      (entry) =>
        `      readonly ${JSON.stringify(storedIdOf(identities, entry))}: NonNullable<typeof import(${JSON.stringify(importPath(output, root, entry.reference.module))})[${JSON.stringify(entry.exportName)}]["~imported"]>;`,
    ),
    "    }",
  ];
}
