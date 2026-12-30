/** Words the warning about an upstream version RelKit was not tested with. */
import { codedFailure, type Failure } from "../diagnostics/failure/index.js";
// Not the printer's entry, which holds the code catalog: production servers print this warning.
import { plainLines } from "../diagnostics/failure-printer/plain.js";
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
 * Builds the record of the warning.
 * @param warning - The warning the dependency check returned.
 * @returns The record, with the tested version to install.
 */
export function dependencyWarningFailure(warning: DependencyWarning): Failure {
  const text = `Run your tests with this version, or install the tested one with \`${warning.install}\`.`;

  return codedFailure({
    code: warning.code,
    severity: "warning",
    message: dependencyWarningMessage(warning),
    found: warning.installedVersion,
    expected: warning.testedThrough,
    fix: { text },
  });
}

/**
 * Formats the warning for a terminal or a server log.
 * @param warning - The warning the dependency check returned.
 * @returns The code and what happened, the next step and the docs link, one per line.
 * @example console.warn(dependencyWarningLines(warning).join("\n"));
 */
export function dependencyWarningLines(warning: DependencyWarning): readonly string[] {
  return plainLines(dependencyWarningFailure(warning));
}
