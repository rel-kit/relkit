/** The three printed forms, with the code catalog bound to them. */

import { diagnosticCode, diagnosticDocsUrl } from "../codes/index.js";
import type { Failure } from "../failure/index.js";
import type {
  CatalogAdvice,
  FailureJson,
  PlainOptions,
  PrintOptions,
  TerminalOptions,
} from "./failure-printer.types.js";
import * as Json from "./json.js";
import * as Plain from "./plain.js";
import * as Terminal from "./terminal.js";

/**
 * Prints a failure for a terminal: one headline, labelled fields, then the outcome.
 * @param failure - The failure.
 * @param options - The width, the command and whether to print long output whole.
 * @returns The lines, without a trailing empty one.
 * @example terminalLines(failure, { columns: process.stderr.columns });
 */
export function terminalLines(failure: Failure, options: TerminalOptions = {}): readonly string[] {
  return Terminal.terminalLines(failure, { catalog, ...options });
}

/**
 * Prints several findings of one line of code under a single headline and location.
 * @param headline - Says how many there are and in which file.
 * @param failures - The findings; the first has the frame and the advice.
 * @param options - The width, the command and whether to print long output whole.
 * @returns The lines, without a trailing empty one.
 * @example groupLines("2 type errors in src/a.ts", [first, second], { columns: 80 });
 */
export function groupLines(
  headline: string,
  failures: readonly [Failure, ...Failure[]],
  options: TerminalOptions = {},
): readonly string[] {
  return Terminal.groupLines(headline, failures, { catalog, ...options });
}

/**
 * Prints a failure for a file, a pipe or CI, without headline and outcome.
 * @param failure - The failure.
 * @param options - The command, colors, and whether an unlocated line names its severity.
 * @returns The lines.
 * @example plainLines(failure); // ["RELKIT_PROJECT_REQUIRED: No package.json was found.", …]
 */
export function plainLines(failure: Failure, options: PlainOptions = {}): readonly string[] {
  return Plain.plainLines(failure, { catalog, ...options });
}

/**
 * Builds the `error` member of a `--json` failure.
 * @param failure - The failure.
 * @param options - The command that failed.
 * @returns A JSON-safe object without absent fields. A wrapper's message names its first cause.
 * @example console.log(JSON.stringify({ ok: false, error: failureJson(failure) }));
 */
export function failureJson(failure: Failure, options: PrintOptions = {}): FailureJson {
  return Json.failureJson(failure, { catalog, ...options });
}

function catalog(code: string): CatalogAdvice | undefined {
  const entry = diagnosticCode(code);

  return entry === undefined ? undefined : { ...entry, docs: diagnosticDocsUrl(code) };
}
