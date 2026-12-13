/**
 * The boundary of `src/templates`, a root of the application beside `src/services`, `src/routes`
 * and `src/platform`. A template and the pieces it shares import other files under
 * `src/templates` and `src/platform`, and nothing of a service or of `src/routes`, as a value or
 * as a type: a template types its props by its descriptor's id with `TemplateProps<"<id>">`.
 */
import type { ApplicationSourceLayer } from "relkit/contracts";
import { TEMPLATES_ROOT } from "./template-files.js";
import type { NormalizedDescriptor } from "./normalize-types.js";

/**
 * Whether a file belongs to the templates root. A flat-layout service at `src/templates` keeps
 * its own layer; `relkit check` reports that service separately.
 * @param layer - The file's layer from the application layout.
 * @param file - Project-relative path.
 * @returns True for a file under `src/templates` that no service owns.
 */
export function isTemplateSource(layer: ApplicationSourceLayer, file: string): boolean {
  return layer.kind === "unowned" && file.startsWith(`${TEMPLATES_ROOT}/`);
}

/**
 * Checks one import of a template file.
 * @param target - The imported file's layer.
 * @param targetFile - The imported file's project-relative path.
 * @returns Whether a template may import it.
 */
export function allowedTemplateDependency(
  target: ApplicationSourceLayer,
  targetFile: string,
): boolean {
  return target.kind === "platform" || isTemplateSource(target, targetFile);
}

/**
 * Says what a template does instead of the import, naming the id when it imports a descriptor.
 * @param descriptors - Normalized descriptors, to find an email or a PDF by its file.
 * @param targetFile - The imported file.
 * @returns The suggestion of the boundary error.
 */
export function templateBoundarySuggestion(
  descriptors: readonly NormalizedDescriptor[],
  targetFile: string,
): string {
  const descriptor = descriptors.find(
    (entry) => (entry.kind === "email" || entry.kind === "pdf") && entry.source.file === targetFile,
  );
  const props = `TemplateProps<${JSON.stringify(descriptor?.id ?? "<id>")}>`;
  return descriptor === undefined
    ? `A template imports only files under src/templates and src/platform. It types its props with ${props} from relkit/emails or relkit/pdfs.`
    : `A template imports nothing from a service. Type its props with ${props} from relkit/${descriptor.kind === "email" ? "emails" : "pdfs"} instead.`;
}
