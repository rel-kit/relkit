/**
 * The diagnostic `relkit check` reports for a failure that is not a configuration issue, such as a
 * coded `defineApp` error thrown while the configuration loads. A message that starts with a
 * `RELKIT_X: ` prefix keeps that code only when the diagnostics catalog has it; any other message
 * is `RELKIT_CHECK_FAILED`, with the removed-package hint when one applies.
 */
import { createDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { diagnosticCode } from "relkit/diagnostics/codes";
import { withRemovedPackageHint } from "../compiler/discovery/removed-packages.js";

/**
 * Projects a failure message into one error diagnostic.
 * @param message - Portable failure message.
 * @returns The catalog code and the text after its prefix, or `RELKIT_CHECK_FAILED`.
 */
export function failureDiagnostic(message: string): Diagnostic {
  const [, code, text] = /^(RELKIT_[A-Z_]+): ([\s\S]+)$/.exec(message) ?? [];
  const entry = code === undefined ? undefined : diagnosticCode(code);
  if (entry === undefined || text === undefined)
    return createDiagnostic({
      code: "RELKIT_CHECK_FAILED",
      severity: "error",
      message: withRemovedPackageHint(message),
    });
  return createDiagnostic({ code: entry.code, severity: "error", message: text });
}
