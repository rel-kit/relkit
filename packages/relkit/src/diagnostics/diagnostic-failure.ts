/** Turns a diagnostic into the record the printer reads. */

import type { Diagnostic } from "./diagnostic.types.js";
import { createFailure, type Failure, type FailureLocation } from "./failure/index.js";

/**
 * Builds the failure record of a diagnostic.
 * @param diagnostic - A normalized diagnostic.
 * @param source - Reads a file's text for the lines around each position; read once per place, in order.
 * @returns The record.
 * @example terminalLines(failureOfDiagnostic(diagnostic));
 */
export function failureOfDiagnostic(
  diagnostic: Diagnostic,
  source?: (file: string) => string | undefined,
): Failure {
  const { code, severity, message, related, suggestion, documentationPath } = diagnostic;
  const { found, expected, causes } = diagnostic;
  const where = locationOf(diagnostic);

  return createFailure({
    code,
    severity,
    message,
    ...(where === undefined ? {} : { where, ...frameOf(where.file, source) }),
    ...(found === undefined ? {} : { found }),
    ...(expected === undefined ? {} : { expected }),
    ...(suggestion === undefined ? {} : { suggestion }),
    ...(documentationPath === undefined ? {} : { docs: documentationPath }),
    ...(related === undefined
      ? {}
      : {
          related: related.map(({ file, line, column, message: note }) => ({
            file,
            line,
            column,
            ...(note === undefined ? {} : { message: note }),
            ...frameOf(file, source),
          })),
        }),
    ...(causes === undefined ? {} : { causes }),
  });
}

function locationOf({ file, line, column, owner }: Diagnostic): FailureLocation | undefined {
  return file === undefined
    ? undefined
    : {
        file,
        ...(line === undefined ? {} : { line }),
        ...(column === undefined ? {} : { column }),
        ...(owner === undefined ? {} : { owner }),
      };
}

function frameOf(
  file: string,
  source: ((file: string) => string | undefined) | undefined,
): { readonly frame?: string } {
  const frame = source?.(file);

  return frame === undefined ? {} : { frame };
}
