/** Renders a diagnostic through the shared failure printer. */

import { Array } from "effect";
import type { Diagnostic } from "./diagnostic.types.js";
import { failureOfDiagnostic } from "./diagnostic-failure.js";
import { groupLines, plainLines, terminalLines } from "./failure-printer/index.js";
import { groupHeadline, withShortTypes, type FindingGroup } from "./findings.js";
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

/** Renders findings that print together in a terminal.
 * @param group - One diagnostic, or several findings of one line of code.
 * @param options - Source, color and terminal settings; `verbose` keeps long types whole.
 * @returns Human-readable text with one location.
 * @throws The source callback's error when called outside renderGroupEffect.
 * @example renderGroup([first, second], { terminal: { columns: 80 } });
 */
export function renderGroup(group: FindingGroup, options: DiagnosticReporterOptions): string {
  const { color = false, terminal = {}, command, source } = options;
  const [first, ...rest] = Array.map(group, (each) =>
    terminal.verbose === true ? each : withShortTypes(each),
  );

  return rest.length === 0
    ? renderDiagnostic(first, { ...options, terminal })
    : groupLines(
        groupHeadline(group),
        [failureOfDiagnostic(first, source), ...rest.map((each) => failureOfDiagnostic(each))],
        { color, ...(command === undefined ? {} : { command }), ...terminal },
      ).join("\n");
}
