/**
 * The types the generated `context-registry.d.ts` gives descriptors. A descriptor's type is the
 * export of its module. A member of a mounted service (Labs) is no export: its type is read from the
 * package's export, and that export from the module `service.ts` imports it from. The type of the
 * mounted service itself would be a cycle when one of its hooks calls a function that uses it.
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { normalizeSourcePath } from "relkit/contracts";
import { readMountedExport } from "../imports/mounted-export.js";
import { importPath } from "./context-registry-paths.js";
import type { ExtractedDescriptor } from "./discovery/extract.js";
import { importProvenance, isImportedMember } from "./imported-members.js";
import { BUILT_IN_EXPORT_TYPE } from "./mounting-calls.js";

/** Renders a descriptor's type for the generated registry. */
export type DescriptorTypeOf = (entry: ExtractedDescriptor) => string;

/**
 * Makes the renderer of one registry, which reads each `service.ts` of an import once.
 * @param output - Absolute generated directory, which the type imports are relative to.
 * @param root - Absolute project root.
 * @returns A function that renders a descriptor's type, such as
 *   `typeof import("../../src/orders/create.js")["create"]`.
 */
export function descriptorTypes(output: string, root: string): DescriptorTypeOf {
  const exports = new Map<string, string>();
  const exportOf = (module: string, container: string) => {
    const known = exports.get(module);
    if (known !== undefined) return known;
    const type = mountedExport(module, container, { output, root });
    exports.set(module, type);
    return type;
  };
  return (entry) => {
    const { container, module } = entry.reference;
    if (container === undefined || !isImportedMember(entry.descriptor.kind, entry.reference))
      return typeOfExport(importPath(output, root, module), entry.exportName);
    const { metadata } = entry.descriptor;
    const exported =
      importProvenance({ metadata }).import?.builtIn === true
        ? BUILT_IN_EXPORT_TYPE
        : exportOf(module, container);
    return `import("relkit/services").ImportedMemberOf<${exported}, ${JSON.stringify(entry.exportName)}>`;
  };
}

/**
 * The type of the export a module mounts: from the module its call's argument is imported from, or,
 * when the source does not show it, from the mounted service.
 */
function mountedExport(
  module: string,
  container: string,
  paths: { readonly output: string; readonly root: string },
): string {
  const { output, root } = paths;
  const file = resolve(root, normalizeSourcePath(module, root));
  const source = existsSync(file) ? readMountedExport(readFileSync(file, "utf8")) : undefined;
  if (source === undefined)
    return `NonNullable<${typeOfExport(importPath(output, root, module), container)}["~imported"]>`;
  const specifier = source.packageName.startsWith(".")
    ? importPath(output, root, join(dirname(file), source.packageName))
    : source.packageName;
  return typeOfExport(specifier, source.exportName);
}

/** The type of a module's export. */
function typeOfExport(specifier: string, name: string): string {
  return `typeof import(${JSON.stringify(specifier)})[${JSON.stringify(name)}]`;
}
