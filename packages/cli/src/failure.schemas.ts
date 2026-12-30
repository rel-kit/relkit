/** The failure record as it crosses a process boundary: a worker, a child or a cache entry. */
import { Schema } from "effect";
import type { Failure } from "relkit/diagnostics/failure";

/** Whose file a location names. */
export const failureOwnerSchema = Schema.Literals(["project", "command"]);
const place = {
  file: Schema.String,
  line: Schema.optionalKey(Schema.Number),
  column: Schema.optionalKey(Schema.Number),
  owner: Schema.optionalKey(failureOwnerSchema),
};

/** A failure record that crosses a process boundary, with the failures it wraps. */
export const failureSchema: Schema.Codec<Failure> = Schema.Struct({
  code: Schema.String,
  message: Schema.String,
  severity: Schema.Literals(["info", "warning", "error"]),
  headline: Schema.optionalKey(Schema.String),
  where: Schema.optionalKey(Schema.Struct(place)),
  frame: Schema.optionalKey(Schema.String),
  found: Schema.optionalKey(Schema.String),
  expected: Schema.optionalKey(Schema.String),
  fix: Schema.optionalKey(
    Schema.Struct({
      text: Schema.String,
      command: Schema.optionalKey(Schema.String),
      note: Schema.optionalKey(Schema.String),
      commands: Schema.optionalKey(Schema.Array(Schema.String)),
    }),
  ),
  suggestion: Schema.optionalKey(Schema.String),
  docs: Schema.optionalKey(Schema.String),
  related: Schema.optionalKey(
    Schema.Array(
      Schema.Struct({
        ...place,
        message: Schema.optionalKey(Schema.String),
        frame: Schema.optionalKey(Schema.String),
      }),
    ),
  ),
  causes: Schema.optionalKey(Schema.Array(Schema.suspend(() => failureSchema))),
  output: Schema.optionalKey(Schema.Struct({ source: Schema.String, text: Schema.String })),
  outcome: Schema.optionalKey(Schema.String),
});
