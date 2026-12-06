/**
 * The rules of `telemetry.database`, shared by `defineApp`'s normalization and the graph
 * validator, so an application and its compiled graph accept the same values. Each rule returns
 * the name of the first invalid option, or undefined; the callers word their own error.
 */
import type { DatabaseTelemetryPolicy } from "./telemetry-config.types.js";

/** The options of `telemetry.database`. */
export const DATABASE_TELEMETRY_KEYS = [
  "statements",
  "slowQueryMs",
  "maxStatementsPerSpan",
  "longTransactionMs",
] as const;

/**
 * Finds the first invalid option of `telemetry.database`.
 * @param value - The candidate settings.
 * @returns `database` for a value that is not an object or has an unknown key, the name of an
 *   invalid option, or undefined when every option is valid.
 */
export function invalidDatabaseTelemetryOption(value: unknown): string | undefined {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return "database";
  const settings = value as Record<string, unknown>;
  if (
    Object.keys(settings).some(
      (key) => !(DATABASE_TELEMETRY_KEYS as readonly string[]).includes(key),
    )
  )
    return "database";
  const integer = (option: unknown, min: number, max: number) =>
    option === undefined ||
    (Number.isSafeInteger(option) && Number(option) >= min && Number(option) <= max);
  if (
    settings.statements !== undefined &&
    settings.statements !== "off" &&
    settings.statements !== "text"
  )
    return "statements";
  if (!integer(settings.slowQueryMs, 0, 3_600_000)) return "slowQueryMs";
  if (!integer(settings.maxStatementsPerSpan, 0, 1_000)) return "maxStatementsPerSpan";
  if (!integer(settings.longTransactionMs, 1, 3_600_000)) return "longTransactionMs";
  return undefined;
}

/**
 * Validates and copies `telemetry.database`.
 * @param value - The candidate settings, or undefined.
 * @returns The settings, or undefined when they are left out.
 * @throws TypeError naming the invalid option.
 */
export function normalizeDatabaseTelemetry(value: unknown): DatabaseTelemetryPolicy | undefined {
  if (value === undefined) return undefined;
  const invalid = invalidDatabaseTelemetryOption(value);
  if (invalid !== undefined)
    throw new TypeError(
      invalid === "database"
        ? "Telemetry database is invalid: use statements, slowQueryMs, maxStatementsPerSpan and longTransactionMs"
        : `Telemetry database.${invalid} is invalid`,
    );
  return { ...(value as DatabaseTelemetryPolicy) };
}
