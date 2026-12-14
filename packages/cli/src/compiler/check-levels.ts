/**
 * Applies the level of each `relkit check` rule (design D14) to the diagnostics of one check.
 * `off` drops a rule's findings, `warn` reports them as warnings and `error` as errors. A finding
 * in `node_modules` is never an error, so a package you installed cannot fail the check.
 */
import { existsSync, readFileSync } from "node:fs";
import { relative } from "node:path";
import type { Diagnostic } from "relkit/diagnostics";
import {
  defaultCheckLevels,
  type CheckLevel,
  type CheckRuleName,
  type LoadedCheckConfig,
} from "./config-loader-optional.js";

/** The deprecation code of the earlier boolean `check.unusedErrors`. */
export const DEPRECATED_CHECK_BOOLEAN = "RELKIT_DEPRECATED_CHECK_BOOLEAN";

const RULE_CODES: Readonly<Record<string, CheckRuleName>> = {
  RELKIT_EXPORT_DEFAULT: "deprecated",
  RELKIT_EXPORT_NAME: "deprecated",
  RELKIT_ID_FORMAT: "idFormat",
  RELKIT_NAME_COLLISION: "nameCollision",
  RELKIT_FUNCTION_ERROR_UNUSED: "unusedErrors",
  RELKIT_DEPENDENCY_UNUSED: "dependencyUnused",
  RELKIT_HANDLE_IN_HANDLER: "handleInHandler",
  RELKIT_HANDLE_UNDECLARED: "handleOutsideStartup",
};

/**
 * The rule whose level decides how a diagnostic is reported.
 * @param code - The diagnostic's code.
 * @returns The rule, or undefined when no level applies to the code.
 */
export function checkRuleOf(code: string): CheckRuleName | undefined {
  return RULE_CODES[code] ?? (code.startsWith("RELKIT_DEPRECATED_") ? "deprecated" : undefined);
}

const SEVERITY: Readonly<Record<Exclude<CheckLevel, "off">, Diagnostic["severity"]>> = {
  warn: "warning",
  error: "error",
};

const inDependency = (file: string | undefined): boolean =>
  file !== undefined && /(?:^|[\\/])node_modules[\\/]/.test(file);

/**
 * Reports the earlier boolean `check.unusedErrors`, when the configuration still writes it.
 * @param check - The loaded rules.
 * @param projectRoot - Absolute project root, for the portable file path.
 * @param configPath - Absolute path of the configuration file.
 * @returns The deprecation at the setting, or nothing.
 */
export function checkBooleanDiagnostics(
  check: LoadedCheckConfig | undefined,
  projectRoot: string,
  configPath: string,
): readonly Diagnostic[] {
  if (check?.booleanUnusedErrors !== true) return [];
  const level = check.levels.unusedErrors;
  const lines = existsSync(configPath) ? readFileSync(configPath, "utf8").split(/\r?\n/) : [];
  const index = Math.max(
    0,
    lines.findIndex((line) => line.includes("unusedErrors")),
  );
  return [
    {
      code: DEPRECATED_CHECK_BOOLEAN,
      severity: "warning",
      message: `check.unusedErrors is a boolean. It takes a level now, so RelKit reads it as "${level}".`,
      file: relative(projectRoot, configPath).replaceAll("\\", "/"),
      line: index + 1,
      column: Math.max(1, (lines[index]?.indexOf("unusedErrors") ?? 0) + 1),
      suggestion: `Write unusedErrors: "${level}" in check, or run relkit migrate.`,
    },
  ];
}

/**
 * Applies the rules' levels to the diagnostics of a check.
 * @param diagnostics - Every diagnostic of the check, as the stages reported them.
 * @param check - The loaded rules; the defaults when the application sets none.
 * @returns The diagnostics to report, with each rule's severity.
 */
export function applyCheckLevels(
  diagnostics: readonly Diagnostic[],
  check: LoadedCheckConfig | undefined,
): readonly Diagnostic[] {
  const levels = check?.levels ?? defaultCheckLevels();
  return diagnostics.flatMap((diagnostic) => {
    const rule = checkRuleOf(diagnostic.code);
    if (rule === undefined) return [diagnostic];
    const level = levels[rule];
    if (level === "off") return [];
    const severity = inDependency(diagnostic.file) ? "warning" : SEVERITY[level];

    return [severity === diagnostic.severity ? diagnostic : { ...diagnostic, severity }];
  });
}
