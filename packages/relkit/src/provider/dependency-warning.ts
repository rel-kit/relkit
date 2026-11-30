/**
 * Formats an untested upstream version as the four-part message `WRITING.md` requires: the code
 * with what happened, the next step and the docs page.
 */
import { diagnosticDocsUrl } from "../diagnostics/codes/index.js";
import type { DependencyWarning } from "./dependency-preflight.types.js";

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
    `  docs: ${diagnosticDocsUrl(warning.code)}`,
  ];
}
