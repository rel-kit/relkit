/**
 * Deprecated forms in the editor (design D17, D19): the warnings `relkit check` gives at the level of
 * `check.deprecated`, shown at their place among the suggestion diagnostics with the check's codes
 * and texts. The check's syntax probes run on the editor's unsaved file; the forms the check reads
 * from evaluated descriptors come from `editor-deprecation-forms.ts`. A warning is never an error,
 * so the plugin stays optional and plain `tsc` reports the same errors.
 */
import type { Diagnostic } from "relkit/diagnostics";
import type ts from "./typescript-parser.js";
import { agentModelFindings } from "./compiler/check-probes/agent-model-deprecation.js";
import { agentSubpathFindings } from "./compiler/check-probes/agent-subpath-deprecation.js";
import type { AuthoredSource, AuthoredSources } from "./compiler/check-probes/authored-sources.js";
import { envBuilderFindings } from "./compiler/check-probes/env-builder-deprecation.js";
import { errorInstanceFindings } from "./compiler/check-probes/error-instance-checks.js";
import { handleKeyFindings } from "./compiler/check-probes/handle-key-deprecation.js";
import { referenceImportFindings } from "./compiler/check-probes/reference-import-deprecation.js";
import { routeExportFindings } from "./compiler/check-probes/route-export-deprecation.js";
import type { DeprecationText } from "./compiler/deprecation-texts.types.js";
import { deprecatedForms } from "./editor-deprecation-forms.js";

/** The diagnostic code of a deprecation warning; its RelKit code leads the message. */
export const DEPRECATION_DIAGNOSTIC = 99002;

/**
 * The deprecation warnings of one file.
 * @param typescript - The editor's TypeScript.
 * @param program - The current program.
 * @param source - The file, with unsaved text.
 * @param root - Absolute project root.
 * @returns One warning per deprecated form, at its node.
 */
export function deprecationDiagnostics(
  typescript: typeof ts,
  program: ts.Program,
  source: ts.SourceFile,
  root: string,
): readonly ts.DiagnosticWithLocation[] {
  if (source.isDeclarationFile || source.fileName.includes("/node_modules/")) return [];
  // The probes resolve factories through local re-exports; the editor reads the one file, so a
  // factory re-exported by a local barrel keeps its local name.
  const authored: AuthoredSource = { source, imports: new Map() };
  const sources: AuthoredSources = {
    files: new Map([[source.fileName, authored]]),
    eventFunctions: false,
  };
  const probed = [
    ...errorInstanceFindings(authored, sources, root),
    ...routeExportFindings(authored, sources, root),
    ...referenceImportFindings(authored, sources, root),
    ...envBuilderFindings(authored, root),
    ...handleKeyFindings(authored, root),
    ...agentModelFindings(authored, root),
    ...agentSubpathFindings(authored, root),
  ].flatMap((finding) => {
    const node = finding.line === undefined ? undefined : nodeAt(typescript, source, finding);
    return node === undefined ? [] : [{ node, text: textOf(finding) }];
  });
  return [...probed, ...deprecatedForms(typescript, program, source, root)].map(
    ({ node, text }) => ({
      file: source,
      start: node.getStart(source),
      length: node.getWidth(source),
      category: typescript.DiagnosticCategory.Warning,
      code: DEPRECATION_DIAGNOSTIC,
      source: "relkit",
      messageText: `${text.code}: ${text.message} ${text.suggestion}`,
    }),
  );
}

/** A probe's warning as code, message and suggestion. */
const textOf = (finding: Diagnostic): DeprecationText => ({
  code: finding.code,
  message: finding.message,
  suggestion: finding.suggestion ?? "",
});

/**
 * The node a probe's warning points at: the outermost node that starts at its line and column.
 * @param typescript - The editor's TypeScript.
 * @param source - The file.
 * @param finding - The warning, with a 1-based line and column.
 * @returns The node, or undefined when the position is outside the file.
 */
function nodeAt(typescript: typeof ts, source: ts.SourceFile, finding: Diagnostic) {
  const lines = source.getLineStarts();
  const line = (finding.line ?? 0) - 1;
  if (line < 0 || line >= lines.length) return undefined;
  const position = source.getPositionOfLineAndCharacter(line, (finding.column ?? 1) - 1);
  let found: ts.Node | undefined;
  const visit = (node: ts.Node): void => {
    if (position < node.getStart(source) || position >= node.getEnd()) return;
    if (node.getStart(source) === position && found === undefined) found = node;
    if (found === undefined) typescript.forEachChild(node, visit);
  };
  typescript.forEachChild(source, visit);
  return found;
}
