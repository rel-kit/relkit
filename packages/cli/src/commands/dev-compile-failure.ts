/** The failure of a project that `relkit dev` checked or bundled and could not run. */
import { failureOfDiagnostic, type Diagnostic } from "relkit/diagnostics";
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { failWith } from "../cli-failure.js";
import type { CliFailureError } from "../cli-errors.js";

const CODE = "RELKIT_DEV_COMPILE_FAILED";

/**
 * Builds the record of a failed check.
 * @param diagnostics - Everything the check found; the errors are the causes.
 * @returns One record whose causes are the findings, each with its location.
 */
export function compileFailure(diagnostics: readonly Diagnostic[]): Failure {
  const errors = diagnostics.filter((diagnostic) => diagnostic.severity === "error");
  const causes = errors.map((diagnostic) => failureOfDiagnostic(diagnostic));

  return createFailure({
    code: CODE,
    message: foundMessage(errors.length),
    ...(causes.length === 0 ? {} : { causes }),
  });
}

function foundMessage(count: number): string {
  if (count === 0) {
    return "The project did not pass its check.";
  }

  return `The project has ${count} ${count === 1 ? "error" : "errors"}.`;
}

/**
 * Builds the error of a generation that was not started.
 * @param diagnostics - Everything the check found.
 * @returns An error that carries the record.
 */
export function compileError(diagnostics: readonly Diagnostic[]): CliFailureError {
  return failWith(compileFailure(diagnostics));
}
