/**
 * The diagnostic `relkit check` reports for a failure that is not a configuration issue, such as a
 * coded error thrown while the configuration or a module loads. A failure keeps its code when the
 * diagnostics catalog has it; any other is `RELKIT_CHECK_FAILED`, with the removed-package hint
 * when one applies. An error of an older package has its code only at the start of its message.
 */
import { createDiagnostic, type Diagnostic, type DiagnosticInput } from "relkit/diagnostics";
import { diagnosticCode } from "relkit/diagnostics/codes";
import type { Failure } from "relkit/diagnostics/failure";
import { withRemovedPackageHint } from "../compiler/discovery/removed-packages.js";

/**
 * Projects a failure into one error diagnostic.
 * @param message - Portable failure message.
 * @param failure - The record of the error, when it carries one.
 * @param cause - What a native error without a RelKit code says, kept under `RELKIT_CHECK_FAILED`.
 * @returns The coded diagnostic, or `RELKIT_CHECK_FAILED`.
 */
export function failureDiagnostic(message: string, failure?: Failure, cause?: Failure): Diagnostic {
  return createDiagnostic(
    coded(message, failure) ?? {
      code: "RELKIT_CHECK_FAILED",
      severity: "error",
      message: withRemovedPackageHint(message),
      ...(cause === undefined ? {} : { causes: [cause] }),
    },
  );
}

/**
 * The diagnostic fields of a module that failed to load: a coded error thrown while it loads, such
 * as an import's `RELKIT_SERVICE_IMPORT_*`, keeps its own code; any other keeps the evaluator's.
 * @param failed - The evaluator's code and message, and the record of the error when it has one.
 * @returns The fields that describe what happened, without a location.
 */
export function loadFailure({
  code,
  message,
  failure,
}: {
  readonly code: string;
  readonly message: string;
  readonly failure?: Failure;
}): DiagnosticInput {
  const own = code === "RELKIT_EVALUATOR_IMPORT_FAILED" ? coded(message, failure) : undefined;

  return own ?? { code, severity: "error", message };
}

function coded(message: string, failure: Failure | undefined): DiagnosticInput | undefined {
  if (failure !== undefined && diagnosticCode(failure.code) !== undefined) {
    return fieldsOf(failure);
  }

  const [, code, text] = /^(RELKIT_[A-Z_]+): ([\s\S]+)$/.exec(message) ?? [];

  return code === undefined || text === undefined || diagnosticCode(code) === undefined
    ? undefined
    : { code, severity: "error", message: text };
}

function fieldsOf({ code, message, found, expected, fix, suggestion, causes }: Failure) {
  const advice =
    suggestion ?? (fix?.command === undefined ? fix?.text : `${fix.text} Run \`${fix.command}\`.`);

  return {
    code,
    severity: "error" as const,
    message,
    ...(found === undefined ? {} : { found }),
    ...(expected === undefined ? {} : { expected }),
    ...(advice === undefined ? {} : { suggestion: advice }),
    ...(causes === undefined ? {} : { causes }),
  };
}
