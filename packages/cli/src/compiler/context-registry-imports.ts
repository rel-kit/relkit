/**
 * The imported services of the generated registry (design D10 and D18, Labs): each folder whose
 * `service.ts` calls `importService`, with the type of the export it imports, and by folder the
 * package and export each mounts, which types the `services` option. The evaluator marks an
 * import's own snapshot with `metadata.import`; an application without an import adds nothing.
 * The entities of an import, which the check adds to the database service it is bound to, are
 * listed in `Relkit.ImportedEntities` by prefixed accessor, typed from the export's declaration.
 */
import { serviceFolderOf } from "./discovery/service-imports.js";
import { importProvenance } from "./imported-members.js";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { storedIdOf } from "./context-registry-identities.js";
import { importPath } from "./context-registry-paths.js";
import { isRecord } from "./normalize-utils-values.js";
import { isDatabaseService } from "./context-registry-capabilities.js";
import { BUILT_IN_EXPORT_TYPE } from "./mounting-calls.js";

/**
 * Renders `Relkit.ImportedServices` and `Relkit.ImportedFolders`.
 * @param descriptors - Extracted descriptors.
 * @param output - Absolute generated directory, which the type imports are relative to.
 * @param root - Absolute project root.
 * @param identities - Resolved IDs keyed by `<module>\0<export name>`.
 * @returns The interfaces' lines, or none without an import.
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
    // A service RelKit ships comes from no installed package.
    return (
      isRecord(metadata) && isRecord(metadata["import"]) && metadata["import"]["builtIn"] !== true
    );
  });
  if (imports.length === 0) return [];
  return [
    "    interface ImportedServices {",
    ...imports.map(
      (entry) =>
        `      readonly ${JSON.stringify(storedIdOf(identities, entry))}: NonNullable<typeof import(${JSON.stringify(importPath(output, root, entry.reference.module))})[${JSON.stringify(entry.exportName)}]["~imported"]>;`,
    ),
    "    }",
    // Plain names, not the export's type: the `services` option of one import reads every other's.
    "    interface ImportedFolders {",
    ...imports.map((entry) => {
      const provenance = importProvenance(
        entry.descriptor as Readonly<Record<string, unknown>>,
      ).import;
      const folder = serviceFolderOf(entry.reference.module);
      return `      readonly ${JSON.stringify(folder)}: { readonly package: ${JSON.stringify(provenance?.["package"] ?? "")}; readonly export: ${JSON.stringify(provenance?.["export"] ?? "")} };`;
    }),
    "    }",
  ];
}

/**
 * Renders `Relkit.ImportedEntities`: each imported entity under its accessor, with its entity type,
 * read from the import's export, and the database service it is bound to.
 * @param descriptors - Extracted descriptors, with the imports' entities added to their databases.
 * @param output - Absolute generated directory, which the type imports are relative to.
 * @param root - Absolute project root.
 * @returns The interface's lines, or none without an imported entity.
 * @experimental
 */
export function importedEntityRegistry(
  descriptors: readonly ExtractedDescriptor[],
  output: string,
  root: string,
): readonly string[] {
  const typeOf = (entry: ExtractedDescriptor) =>
    `typeof import(${JSON.stringify(importPath(output, root, entry.reference.module))})[${JSON.stringify(entry.exportName)}]`;
  const imports = new Map(
    descriptors.flatMap((entry) => {
      const metadata: unknown =
        entry.descriptor.kind === "service" ? entry.descriptor.metadata : undefined;
      return isRecord(metadata) &&
        isRecord(metadata["import"]) &&
        typeof metadata["import"]["service"] === "string"
        ? [[metadata["import"]["service"], entry] as const]
        : [];
    }),
  );
  const lines = descriptors
    .filter((entry) => isDatabaseService(entry))
    .flatMap((database) => {
      const metadata: unknown = database.descriptor.metadata;
      const capability = isRecord(metadata) ? metadata["capability"] : undefined;
      const nodes =
        isRecord(capability) && Array.isArray(capability["entities"]) ? capability["entities"] : [];
      return nodes.flatMap((node: unknown) => {
        const imported =
          isRecord(node) && isRecord(node["imported"]) ? node["imported"] : undefined;
        const source = imports.get(String(imported?.["service"]));
        if (imported === undefined || source === undefined || !isRecord(node)) return [];
        const exported =
          imported["builtIn"] === true
            ? BUILT_IN_EXPORT_TYPE
            : `NonNullable<${typeOf(source)}["~imported"]>`;
        return [
          `      readonly ${JSON.stringify(node["name"])}: { readonly entity: NonNullable<NonNullable<${exported}["~entities"]>[${JSON.stringify(imported["key"])}]>; readonly database: ${typeOf(database)} };`,
        ];
      });
    });
  return lines.length === 0 ? [] : ["    interface ImportedEntities {", ...lines, "    }"];
}
