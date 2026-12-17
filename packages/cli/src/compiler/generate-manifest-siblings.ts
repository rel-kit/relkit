/**
 * The manifest statement that binds the siblings of an application's imports (design D18, Labs). An
 * imported export may call another export of its package; the statement hands every import with
 * its service name to `bindImportSiblings` before any identity binding makes a member, so a member
 * finds its sibling's folder whatever order the modules bind in. An application without an import
 * gets no statement.
 */
import { nameOfStoredId, normalizeSourcePath, SourceLocationError } from "relkit/contracts";
import type { ManifestGenerationInput } from "./generate-manifest.js";
import type { ImportBinding } from "./generate-manifest-utils.js";
import { importProvenance } from "./imported-members.js";
import type { NormalizedDescriptor } from "./normalize-types.js";

/** The local name the manifest imports `bindImportSiblings` under. */
export const BIND_IMPORT_SIBLINGS = "__relkit_bindImportSiblings";

/**
 * The statement binding every import of the application, or none.
 * @param descriptors - Ordered normalized descriptors.
 * @param bindings - Source modules indexed by their deterministic import aliases.
 * @param input - Compiler input and source provenance.
 * @returns One statement, or none without an import.
 */
export function importSiblingStatements(
  descriptors: readonly NormalizedDescriptor[],
  bindings: ReadonlyMap<string, ImportBinding>,
  input: ManifestGenerationInput,
): readonly string[] {
  const imports = descriptors.flatMap((descriptor) => {
    const reference = descriptor.reference;
    if (descriptor.kind !== "service" || reference === undefined) return [];
    const value = descriptor.value as Readonly<Record<string, unknown>> | null;
    if (value === null || importProvenance(value).import === undefined) return [];
    const binding = bindings.get(modulePath(reference.module, input) ?? "");
    if (binding === undefined) return [];
    return [
      `{ descriptor: ${binding.alias}[${JSON.stringify(reference.exportName)}], service: ${JSON.stringify(nameOfStoredId(descriptor.id))} }`,
    ];
  });
  return imports.length === 0
    ? []
    : [`${BIND_IMPORT_SIBLINGS}({ imports: [${imports.sort().join(", ")}] });`];
}

/**
 * The module's project path.
 * @param module - The module's absolute path.
 * @param input - Compiler input, with the project root.
 * @returns The project-relative path, or undefined outside the project.
 */
function modulePath(module: string, input: ManifestGenerationInput): string | undefined {
  try {
    return normalizeSourcePath(module, input.projectRoot);
  } catch (error) {
    if (!(error instanceof SourceLocationError)) throw error;
    return undefined;
  }
}
