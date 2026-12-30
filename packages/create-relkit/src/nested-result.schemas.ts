/**
 * The JSON a nested `relkit` command prints, as far as another command reads it. Every field newer
 * than 1.9 is optional: the project may have an older CLI.
 */

import { Schema } from "effect";
import type { FailureFix } from "relkit/diagnostics/failure";

const text = Schema.optionalKey(Schema.String);
const number = Schema.optionalKey(Schema.Number);
const place = { file: Schema.String, line: number, column: number };

/** A failure as `--json` prints it, or as a diagnostic carries it among its causes. */
export interface NestedRecord {
  readonly code: string;
  readonly message: string;
  /** The printed form is one text; a record keeps the command apart. */
  readonly fix?: string | FailureFix;
  readonly suggestion?: string;
  readonly docs?: string;
  readonly found?: string;
  readonly expected?: string;
  readonly where?: { readonly file: string; readonly line?: number; readonly column?: number };
  readonly causes?: readonly NestedRecord[];
  readonly output?: { readonly source: string; readonly text: string };
}

const recordSchema: Schema.Codec<NestedRecord> = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  fix: Schema.optionalKey(
    Schema.Union([
      Schema.String,
      Schema.Struct({ text: Schema.String, command: text, note: text }),
    ]),
  ),
  suggestion: text,
  docs: text,
  found: text,
  expected: text,
  where: Schema.optionalKey(Schema.Struct(place)),
  causes: Schema.optionalKey(Schema.Array(Schema.suspend(() => recordSchema))),
  output: Schema.optionalKey(Schema.Struct({ source: Schema.String, text: Schema.String })),
});

/** A command that stopped before it had a result; an error of the application has no such code. */
export const errorResultSchema = Schema.Struct({ error: recordSchema }).check(
  Schema.makeFilter(({ error }) => error.code.startsWith("RELKIT_")),
);

/** What every version of a diagnostic has. */
export const bareDiagnosticSchema = Schema.Struct({
  code: Schema.String,
  severity: Schema.String,
  message: Schema.String,
});

/** One diagnostic with every field another command reads. */
export const diagnosticSchema = Schema.Struct({
  ...bareDiagnosticSchema.fields,
  file: text,
  line: number,
  column: number,
  descriptorId: text,
  related: Schema.optionalKey(Schema.Array(Schema.Struct({ ...place, message: text }))),
  suggestion: text,
  documentationPath: text,
  found: text,
  expected: text,
  causes: Schema.optionalKey(Schema.Array(recordSchema)),
});

/** One diagnostic of a nested check. */
export interface NestedDiagnostic extends Schema.Schema.Type<typeof diagnosticSchema> {}

/** The result of `relkit check` and of `relkit dev --prepare`. */
export const checkResultSchema = Schema.Struct({
  ok: Schema.Boolean,
  diagnostics: Schema.Array(Schema.Unknown),
});

const doctorCheckSchema = Schema.Struct({
  ok: Schema.Boolean,
  message: Schema.String,
  details: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)),
});

/** One prerequisite of a nested doctor. */
export interface NestedDoctorCheck extends Schema.Schema.Type<typeof doctorCheckSchema> {}

/** The result of `relkit doctor`. */
export const doctorResultSchema = Schema.Struct({
  ok: Schema.Boolean,
  checks: Schema.Array(doctorCheckSchema),
});
