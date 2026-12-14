/**
 * Small text pieces of the generated `context-registry.d.ts`: the import specifier from the generated
 * file to an authored module, and the `@deprecated` note on a handle key by stored ID (design D13).
 */
import { relative, resolve } from "node:path";
import { normalizeSourcePath } from "relkit/contracts";
import { handleKeyPath } from "./check-probes/handle-key-deprecation.js";

/**
 * Computes a portable relative import between generated output and authored source.
 * @param output - Generated output filename.
 * @param root - Canonical root used for path resolution.
 * @param module - Authored source module path.
 * @returns A POSIX relative import specifier with the required module extension.
 */
export function importPath(output: string, root: string, module: string): string {
  const source = resolve(root, normalizeSourcePath(module, root));
  const path = relative(output, source)
    .replaceAll("\\", "/")
    .replace(/\.(?:[cm]?ts|tsx)$/, ".js");
  return path.startsWith(".") ? path : `./${path}`;
}

/**
 * The note that marks a handle key by stored ID as deprecated, naming its nested path.
 * @param handlePath - The handle's property, such as `cache`; undefined for any other registry.
 * @param id - The stored ID the key is.
 * @returns The note's line, or nothing when the ID has no nested path.
 */
export function deprecatedKey(handlePath: string | undefined, id: string): readonly string[] {
  if (handlePath === undefined) return [];
  const name = handleKeyPath(id);
  return name === undefined
    ? []
    : [`    /** @deprecated Read it by service and name: relkit.${handlePath}.${name}. */`];
}
