/** The log record of one finished pass of the type checker. */
import type { DevLog } from "../commands/dev.types.js";
import type { TypecheckDiagnostic } from "./typecheck-output.types.js";

/** Diagnostics included in one log record; the count is always complete. */
const REPORTED_DIAGNOSTICS = 20;

/**
 * Logs one finished pass.
 * @param log - Session log.
 * @param diagnostics - Diagnostics of the pass.
 * @param errors - Error count reported by the checker.
 */
export function reportPass(
  log: DevLog,
  diagnostics: readonly TypecheckDiagnostic[],
  errors: number,
): void {
  if (errors === 0) {
    log({ level: "info", event: "dev.typecheck.passed", fields: { errors: 0 } });

    return;
  }

  log({
    level: "warn",
    event: "dev.typecheck.failed",
    fields: {
      errors,
      diagnostics: diagnostics.slice(0, REPORTED_DIAGNOSTICS).map((entry) => ({ ...entry })),
    },
  });
}
