/** Reads the optional tooling section: the level of each `relkit check` rule (design D14). */
import { CONFIG_CODES, type ConfigIssue } from "./config-loader-types.js";
import { readRecord } from "./config-loader-utils.js";

/** How a check rule's findings are reported. */
export type CheckLevel = "off" | "warn" | "error";

/** Every rule a level can be set for, in the order the documentation lists them. */
export const CHECK_RULES = [
  "deprecated",
  "idFormat",
  "nameCollision",
  "unusedErrors",
  "dependencyUnused",
  "handleInHandler",
  "handleOutsideStartup",
] as const;

/** A rule a level can be set for. */
export type CheckRuleName = (typeof CHECK_RULES)[number];

/** Check rules after defaults are applied. */
export interface LoadedCheckConfig {
  /** Whether the unused-errors rule runs at all: its level is not `off`. */
  readonly unusedErrors: boolean;
  /** The level of every rule. */
  readonly levels: Readonly<Record<CheckRuleName, CheckLevel>>;
  /** The earlier boolean `unusedErrors` was written, which is reported as deprecated. */
  readonly booleanUnusedErrors?: true;
}

const LEVELS: readonly string[] = ["off", "warn", "error"];

/**
 * The level of each rule when the application sets none: `warn`, except `unusedErrors` and
 * `handleOutsideStartup`, which are off, and `idFormat`, which follows `deprecated`.
 * @param deprecated - The level of `deprecated`, which `idFormat` follows.
 * @returns The default levels.
 */
export function defaultCheckLevels(
  deprecated: CheckLevel = "warn",
): Readonly<Record<CheckRuleName, CheckLevel>> {
  return {
    deprecated,
    idFormat: deprecated,
    nameCollision: "warn",
    unusedErrors: "off",
    dependencyUnused: "warn",
    handleInHandler: "warn",
    handleOutsideStartup: "off",
  };
}

const isRule = (key: string): key is CheckRuleName =>
  (CHECK_RULES as readonly string[]).includes(key);

/**
 * Validates the `check` settings.
 * @param value - Declared settings inspected without coercion.
 * @param issues - Caller-owned ordered configuration issues.
 * @returns The rules with defaults applied.
 */
export function readCheck(value: unknown, issues: ConfigIssue[]): LoadedCheckConfig {
  const record = value === undefined ? {} : (readRecord(value, "check", issues) ?? {});
  const declared: Partial<Record<CheckRuleName, CheckLevel>> = {};
  let booleanUnusedErrors = false;
  for (const [key, level] of Object.entries(record)) {
    if (!isRule(key)) {
      issues.push({
        code: CONFIG_CODES.key,
        path: `check.${key}`,
        message: `check.${key} is not a check rule. Use one of ${CHECK_RULES.join(", ")}.`,
      });
    } else if (key === "unusedErrors" && typeof level === "boolean") {
      booleanUnusedErrors = true;
      declared.unusedErrors = level ? "warn" : "off";
    } else if (typeof level === "string" && LEVELS.includes(level)) {
      declared[key] = level as CheckLevel;
    } else {
      issues.push({
        code: CONFIG_CODES.behavior,
        path: `check.${key}`,
        message: `check.${key} must be "off", "warn" or "error".`,
      });
    }
  }
  const levels = { ...defaultCheckLevels(declared.deprecated), ...declared };
  return Object.freeze({
    unusedErrors: levels.unusedErrors !== "off",
    levels: Object.freeze(levels),
    ...(booleanUnusedErrors ? { booleanUnusedErrors: true as const } : {}),
  });
}

/**
 * Validates the optional sections and returns only those that are set.
 * @param record - Validated tooling configuration object.
 * @param issues - Caller-owned ordered configuration issues.
 * @returns `check` when the application declares it.
 */
export function readOptionalSections(
  record: Readonly<Record<string, unknown>>,
  issues: ConfigIssue[],
): { readonly check?: LoadedCheckConfig } {
  const check = readCheck(record.check, issues);
  return record.check === undefined ? {} : { check };
}
