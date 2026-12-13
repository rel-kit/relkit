/**
 * Formats an untested upstream version as the four-part message `WRITING.md` requires: the code
 * with what happened, the next step and the docs page.
 */
import type { DependencyWarning } from "./dependency-preflight.types.js";

// The code's generated error page. A literal, not `diagnosticDocsUrl`, so production server bundles
// that start the dependency check do not carry the whole diagnostics catalog.
const UNTESTED_DOCS_URL = "https://relkit.dev/docs/errors/relkit-dependency-version-untested";

/**
 * Describes one accepted but untested upstream version.
 * @param warning - The warning the dependency check returned.
 * @returns What happened, in one sentence, without the code.
 * @example dependencyWarningMessage(warning); // "langchain 1.7.0 is newer than 1.6.8, …"
 */
export function dependencyWarningMessage(warning: DependencyWarning): string {
  return `${warning.package} ${warning.installedVersion} is newer than ${warning.testedThrough}, the highest version this RelKit release was tested with; it is inside the supported range ${warning.supportedRange}, so it runs untested.`;
}

/**
 * Formats the warning for a terminal or a server log.
 * @param warning - The warning the dependency check returned.
 * @returns The code and what happened, the next step and the docs link, one per line.
 * @example console.warn(dependencyWarningLines(warning).join("\n"));
 */
export function dependencyWarningLines(warning: DependencyWarning): readonly string[] {
  return [
    `${warning.code}: ${dependencyWarningMessage(warning)}`,
    `  next: Run your tests with this version, or install the tested one with \`${warning.install}\`.`,
    `  docs: ${UNTESTED_DOCS_URL}`,
  ];
}
