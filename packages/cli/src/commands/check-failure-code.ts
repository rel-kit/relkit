/**
 * The diagnostic `relkit check` reports for a failure that is not a configuration issue, such as a
 * coded error thrown while the configuration or a module loads. A failure keeps its code when the
 * diagnostics catalog has it; any other is `RELKIT_CHECK_FAILED`, with the removed-package hint
 * when one applies. A code is read from the error, never from its words.
 */
import { resolve } from "node:path";
import { createDiagnostic, type Diagnostic, type DiagnosticInput } from "relkit/diagnostics";
import { diagnosticCode } from "relkit/diagnostics/codes";
import type { Failure, FailureLocation } from "relkit/diagnostics/failure";
import { applicationFailure } from "../supervisor/application-failure.js";
import { frameOwners } from "../supervisor/stack-frames.js";
import { withRemovedPackageHint } from "../compiler/discovery/removed-packages.js";

/**
 * Projects a failure into one error diagnostic.
 * @param message - Portable failure message.
 * @param failure - The record of the error, when it carries one.
 * @param cause - What a native error without a RelKit code says, kept under `RELKIT_CHECK_FAILED`.
 * @param place - The file and line that raised it, when a file of the project did.
 * @returns The coded diagnostic, or `RELKIT_CHECK_FAILED`.
 */
export function failureDiagnostic(
  message: string,
  failure?: Failure,
  cause?: Failure,
  place: Partial<FailureLocation> = {},
): Diagnostic {
  return createDiagnostic({
    ...(coded(failure) ?? {
      code: "RELKIT_CHECK_FAILED",
      severity: "error" as const,
      message: withRemovedPackageHint(message),
      ...(cause === undefined ? {} : { causes: [cause] }),
    }),
    ...place,
  });
}

/**
 * Finds the file of the project that raised an error while it loaded.
 * @typeParam Thrown - The caught value.
 * @param thrown - The caught value.
 * @param projectRoot - Root of the application.
 * @returns The place, or nothing when no file of the project is on the stack.
 */
export function failurePlace<Thrown>(
  thrown: Thrown,
  projectRoot: string,
): Partial<FailureLocation> {
  const { where } = applicationFailure(thrown, projectRoot);

  // A diagnostic needs a whole position; the start of the file stands for an unknown one.
  return where === undefined ||
    frameOwners(projectRoot)(resolve(projectRoot, where.file)) !== "project"
    ? {}
    : { file: where.file, line: where.line ?? 1, column: where.column ?? 1 };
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
  const own = code === "RELKIT_EVALUATOR_IMPORT_FAILED" ? coded(failure) : undefined;

  return own ?? { code, severity: "error", message };
}

function coded(failure: Failure | undefined): DiagnosticInput | undefined {
  return failure !== undefined && diagnosticCode(failure.code) !== undefined
    ? fieldsOf(failure)
    : undefined;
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
