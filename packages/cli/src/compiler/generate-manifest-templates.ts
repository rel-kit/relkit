/**
 * The template loaders of the runtime manifest: for every email and PDF, a function that imports
 * its resolved template with a static path. Nothing imports a template until a loader runs, so
 * `relkit check` and graph compilation load no engine, and the production bundle follows the
 * static path and includes each template.
 */
import { descriptorTemplate } from "./normalize-graph-templates.js";
import type { NormalizedDescriptor } from "./normalize-types.js";

/** Loader expressions by kind, each keyed by descriptor id. */
export interface TemplateLoaders {
  readonly emails: ReadonlyMap<string, string>;
  readonly pdfs: ReadonlyMap<string, string>;
}

/**
 * Builds one loader expression per email and PDF.
 * @param descriptors - Normalized descriptors.
 * @param importPath - Turns a project-relative source path into the manifest's import specifier.
 * @returns Loader expressions by kind.
 */
export function templateLoaders(
  descriptors: readonly NormalizedDescriptor[],
  importPath: (module: string) => string,
): TemplateLoaders {
  const loaders = (kind: "email" | "pdf") =>
    new Map(
      descriptors
        .filter((descriptor) => descriptor.kind === kind)
        .map((descriptor) => [
          descriptor.id,
          `() => import(${JSON.stringify(importPath(descriptorTemplate(descriptor).path))})`,
        ]),
    );
  return { emails: loaders("email"), pdfs: loaders("pdf") };
}
