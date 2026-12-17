/**
 * The `export.ts` modules the generated manifest imports (design D6, Labs). Each one records its
 * exported service as it is evaluated, which is how the engine of the package's own project finds
 * the service's `dev` props and hook implementations. An `export.ts` has no descriptor of its own,
 * so the descriptor modules the manifest imports would not reach it. The import is a bare one: a
 * TypeScript transpiler drops a namespace import nothing reads.
 */
import { existsSync } from "node:fs";
import { join, posix } from "node:path";
import { importPath } from "./generate-manifest-format.js";
import type { ManifestGenerationInput } from "./generate-manifest.types.js";

/**
 * The project-relative `export.ts` of every service in the graph that has one.
 * @param input - Manifest input with the graph and the project root.
 * @returns Module paths such as `src/services/moyasar/export.ts`, sorted.
 */
function exportModules(input: ManifestGenerationInput): readonly string[] {
  const root = input.projectRoot;
  if (root === undefined || input.graph === undefined) return [];
  return input.graph.nodes
    .filter((node) => node.kind === "service" && !node.id.includes("."))
    .map((node) => exportFileOf(node.source.file))
    .filter((module) => existsSync(join(root, module)))
    .sort();
}

/**
 * Puts a bare import of every `export.ts` before the rendered manifest.
 * @param input - Manifest input with the graph and the project root.
 * @param manifest - The rendered manifest source.
 * @returns The source, unchanged when no service has an `export.ts`.
 */
export function withExportImports(input: ManifestGenerationInput, manifest: string): string {
  const imports = exportModules(input).map(
    (module) => `import ${JSON.stringify(importPath(module, input))};`,
  );
  return imports.length === 0 ? manifest : `${imports.join("\n")}\n${manifest}`;
}

/**
 * The `export.ts` beside a service's `service.ts`, in either layout.
 * @param serviceFile - Project-relative path of the service's source file.
 * @returns The project-relative path of its `export.ts`.
 */
export function exportFileOf(serviceFile: string): string {
  return posix.join(posix.dirname(serviceFile.replaceAll("\\", "/")), "export.ts");
}
