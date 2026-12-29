/** The message in which a server's process says what stopped its application. */
import { Schema } from "effect";
import { failureSchema } from "../failure.schemas.js";

/** The record of the error, and its stack for `--verbose`. */
export const applicationFailureSchema = Schema.Struct({
  failure: failureSchema,
  stack: Schema.optionalKey(Schema.String),
});

/** The message as `server-entry` sends it. */
export const applicationFailureMessageSchema = Schema.Struct({
  relkitApplicationFailure: applicationFailureSchema,
});
