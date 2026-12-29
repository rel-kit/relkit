import { formatDiagnostics, type Diagnostic } from "relkit/diagnostics";
import { projectSource } from "./diagnostic-source.js";

/**
 * Formats already accepted diagnostics through the retained synchronous presentation edge.
 * @param projectRoot - Source evidence root.
 * @param diagnostics - Compiler-owned records.
 * @param color - Explicit existing terminal policy.
 * @returns Existing multiline compile failure text.
 */
export function formatDevDiagnostics(
  projectRoot: string,
  diagnostics: readonly Diagnostic[],
  color = false,
): string {
  if (!diagnostics.length) return "Project check failed.";
  return formatDiagnostics(diagnostics, {
    projectRoot,
    color,
    source: projectSource(projectRoot),
  });
}
