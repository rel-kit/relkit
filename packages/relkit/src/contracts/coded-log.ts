/** Log lines of a failure that RelKit goes on from: a code to look up, and what failed. */
import { Effect } from "effect";
import { systemFailure } from "../diagnostics/failure/index.js";

/** How many wrappers of an error are read for its code. */
const DEEPEST_LINK = 4;

/** Bounded names of an error, for a log. */
export type ErrorSummary = Record<string, string | number>;

/**
 * Logs a failure that RelKit goes on from.
 * @param code - The `RELKIT_*` code of the catalog.
 * @param message - What failed and what happens now.
 * @param error - The caught error; its words stay out of the log, since they can hold a path, a URL
 *   or a credential. A server that could not be reached is named.
 * @returns The log.
 * @example Effect.catch(work, (error) => logCodedWarning("RELKIT_INSPECTION_INCOMPLETE", "A record was lost.", error));
 */
export function logCodedWarning(
  code: string,
  message: string,
  error?: unknown,
): Effect.Effect<void> {
  const system = systemFailure(error);
  const reason = system?.code === "RELKIT_CONNECTION_FAILED" ? `: ${system.message}` : "";

  return Effect.logWarning(`${message}${reason}`).pipe(
    Effect.annotateLogs({ code, ...(error === undefined ? {} : errorSummary(error)) }),
  );
}

/**
 * Identifies an error without its message, which may hold paths, URLs or credentials.
 * @param error - The error.
 * @returns Bounded error tag, safe operation label, native code and HTTP status when present.
 * @remarks Codes must be constant-case (`ENOENT`, `RELKIT_TIMEOUT`), a SQLSTATE or errno integers, which
 * excludes IDs and token-shaped values.
 */
export function errorSummary(error: unknown): ErrorSummary {
  if (typeof error !== "object" || error === null) return { error: typeof error };
  const field = (value: unknown, key: string) =>
    typeof value === "object" && value !== null && key in value
      ? (value as Record<string, unknown>)[key]
      : undefined;
  const matching = (pattern: RegExp) => (value: unknown) =>
    typeof value === "string" && pattern.test(value) ? value : undefined;
  const tag = matching(/^[A-Za-z_$][\w$]{0,79}$/);
  const label = matching(/^[\w.:-]{1,80}$/);
  // `ENOENT` and `RELKIT_TIMEOUT`, or the five characters of a SQLSTATE such as `42P01`.
  const constant = matching(/^(?:[A-Z][A-Z0-9_]{1,79}|\d[\dA-Z]{4})$/);
  const code = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) ? value : constant(value);
  const status = (value: unknown) =>
    typeof value === "number" && Number.isInteger(value) && value >= 100 && value <= 599
      ? value
      : undefined;
  const nested = field(error, "cause");
  const summary: Record<string, string | number> = {};
  const name = tag(field(error, "_tag")) ?? tag(field(error, "name"));
  const operation = label(field(error, "operation"));
  const errorCode = chainOf(error)
    .map((link) => code(field(link, "code")))
    .find((found) => found !== undefined);
  const errorStatus = status(field(error, "status")) ?? status(field(nested, "status"));
  if (name !== undefined) summary.error = name;
  if (operation !== undefined) summary.error_operation = operation;
  if (errorCode !== undefined) summary.error_code = errorCode;
  if (errorStatus !== undefined) summary.error_status = errorStatus;
  return summary;
}

/** The error and what it wraps: a driver's code sits a few errors deep, under `cause` or `reason`. */
function chainOf(error: unknown, depth = 0): readonly unknown[] {
  if (depth > DEEPEST_LINK || typeof error !== "object" || error === null) {
    return [];
  }

  const { cause, reason } = error as { readonly cause?: unknown; readonly reason?: unknown };

  return [error, ...chainOf(cause ?? reason, depth + 1)];
}
