/** Prints the failures and findings of a development log record as every command prints them. */
import { Schema } from "effect";
import { formatDiagnostics, type DiagnosticInput } from "relkit/diagnostics";
import type { Failure } from "relkit/diagnostics/failure";
import { plainLines, terminalLines } from "relkit/diagnostics/failure-printer";
import type { LogRecord } from "relkit/runtime-effect";
import { failureSchema } from "../failure.schemas.js";
import { diagnosticSchema } from "./dev-check.schemas.js";
import { withFrames } from "./diagnostic-source.js";
import type { DevLogFormatOptions } from "./dev-log-format.types.js";

/** The command whose log this is, which decides what a catalog fix may name. */
const COMMAND = "dev";

/**
 * Lays out what a log record carries besides its line.
 * @param fields - The fields of the record.
 * @param options - Width, color and form of the output.
 * @returns The lines to print under the record, or undefined for a record without any.
 */
export function carriedLines(
  fields: LogRecord["fields"],
  options: DevLogFormatOptions,
): readonly string[] | undefined {
  const { failure, diagnostics } = fields;

  if (Schema.is(failureSchema)(failure)) {
    return failureBlock(failure, options);
  } else if (Schema.is(Schema.Array(diagnosticSchema))(diagnostics) && diagnostics.length > 0) {
    return findingBlock(diagnostics, options);
  } else {
    return undefined;
  }
}

function failureBlock(failure: Failure, options: DevLogFormatOptions): readonly string[] {
  const { interactive, source, color, columns, verbose } = options;
  const layout = { command: COMMAND, ...defined({ color, columns, verbose }) };
  const framed = source === undefined ? failure : withFrames(failure, source);

  return interactive === true
    ? ["", ...terminalLines(framed, layout), ""]
    : plainLines(framed, layout);
}

function findingBlock(
  diagnostics: readonly DiagnosticInput[],
  options: DevLogFormatOptions,
): readonly string[] {
  const { interactive, source, color, columns, verbose } = options;
  const text = formatDiagnostics(diagnostics, {
    command: COMMAND,
    ...defined({ color, source }),
    ...(interactive === true ? { terminal: defined({ columns, verbose }) } : {}),
  }).split("\n");

  return interactive === true ? ["", ...text, ""] : text;
}

/** Leaves out the options nobody set, so the printer applies its own defaults. */
function defined<Options extends object>(
  options: Options,
): { readonly [Name in keyof Options]?: NonNullable<Options[Name]> } {
  return Object.fromEntries(Object.entries(options).filter(([, value]) => value !== undefined)) as {
    readonly [Name in keyof Options]?: NonNullable<Options[Name]>;
  };
}
