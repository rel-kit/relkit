/** The warnings of an import command: coded findings beside its result, which never fail it. */
import { createFailure, type Failure } from "relkit/diagnostics/failure";
import { failureJson } from "relkit/diagnostics/failure-printer";
import { failureLines, PIPED } from "../cli-reporter.js";
import type { CliCommandContext } from "../main-support.js";

/**
 * Builds a warning.
 * @param code - Its catalog code.
 * @param message - What the reader should know, in one sentence.
 * @param causes - Why, when another error says it.
 * @returns The record.
 * @experimental
 */
export function importWarning(
  code: string,
  message: string,
  causes: readonly Failure[] = [],
): Failure {
  return createFailure({
    code,
    message,
    severity: "warning",
    ...(causes.length === 0 ? {} : { causes }),
  });
}

/**
 * Lays the warnings out below the result of a command.
 * @param context - The invocation's output form.
 * @param warnings - The warnings, in order.
 * @returns The lines, none without a warning.
 * @experimental
 */
export function warningLines(
  { form = PIPED, command }: CliCommandContext,
  warnings: readonly Failure[],
): readonly string[] {
  return warnings.flatMap((warning) => failureLines(warning, form, command));
}

/**
 * Adds the warnings to the JSON document of a command.
 * @param warnings - The warnings, in order.
 * @returns The field, or nothing without a warning.
 * @experimental
 */
export function warningsField(warnings: readonly Failure[]) {
  return warnings.length === 0 ? {} : { warnings: warnings.map((warning) => failureJson(warning)) };
}
