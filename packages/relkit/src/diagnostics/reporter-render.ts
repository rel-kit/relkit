/** Renders a diagnostic through the shared failure printer. */

import type { Diagnostic } from "./diagnostic.types.js";
import { failureOfDiagnostic } from "./diagnostic-failure.js";
import { plainLines, terminalLines } from "./failure-printer/index.js";
import type { DiagnosticReporterOptions } from "./reporter.types.js";

/** Renders an already normalized diagnostic and optional source excerpt.
 * @param diagnostic - Normalized diagnostic.
 * @param options - Source, color and terminal settings.
 * @returns Human-readable text: labelled fields in a terminal, one line and its hints elsewhere.
 * @throws The source callback's error when called outside renderDiagnosticEffect.
 * @example renderDiagnostic({ code: "X", severity: "info", message: "Note" }, {});
 */
export function renderDiagnostic(
  diagnostic: Diagnostic,
  options: DiagnosticReporterOptions,
): string {
  const failure = failureOfDiagnostic(diagnostic, options.source);
  const { color = false, terminal, command } = options;
  const shared = { color, ...(command === undefined ? {} : { command }) };

  return (
    terminal === undefined
      ? plainLines(failure, { ...shared, severity: true })
      : terminalLines(failure, { ...shared, ...terminal })
  ).join("\n");
}
