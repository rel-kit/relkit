/** The one printer of failures, with the code catalog bound to it. It imports no Effect module. */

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

export type * from "./failure-printer.types.js";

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
