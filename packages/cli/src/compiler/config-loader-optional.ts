/** Reads the optional tooling section: the opt-in `relkit check` rules. */
import { CONFIG_CODES, type ConfigIssue } from "./config-loader-types.js";
import { readBoolean } from "./config-loader-fields.js";
import { readRecord } from "./config-loader-utils.js";

/** Opt-in check rules after defaults are applied. */
export interface LoadedCheckConfig {
  readonly unusedErrors: boolean;
}

/**
 * Validates the `check` settings; every rule is off unless enabled.
 * @param value - Declared settings inspected without coercion.
 * @param issues - Caller-owned ordered configuration issues.
 * @returns The rules with defaults applied.
 */
export function readCheck(value: unknown, issues: ConfigIssue[]): LoadedCheckConfig {
  if (value === undefined) return Object.freeze({ unusedErrors: false });
  const record = readRecord(value, "check", issues);
  if (record === undefined) return Object.freeze({ unusedErrors: false });
  for (const key of Object.keys(record))
    if (key !== "unusedErrors")
      issues.push({
        code: CONFIG_CODES.key,
        path: `check.${key}`,
        message: `Unknown check setting "${key}".`,
      });
  return Object.freeze({
    unusedErrors: readBoolean(record.unusedErrors, "check.unusedErrors", false, issues),
  });
}

/**
 * Validates the optional sections and returns only those that are set.
 * @param record - Validated tooling configuration object.
 * @param issues - Caller-owned ordered configuration issues.
 * @returns `check` when a rule is enabled.
 */
export function readOptionalSections(
  record: Readonly<Record<string, unknown>>,
  issues: ConfigIssue[],
): { readonly check?: LoadedCheckConfig } {
  const check = readCheck(record.check, issues);
  return check.unusedErrors ? { check } : {};
}
