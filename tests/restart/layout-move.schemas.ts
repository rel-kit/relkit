/** Validates public native restart outcomes without replacing the provider's persisted record format. */
import { Schema } from "effect";

/** Native agent worker's observed lifecycle, revision and public transcript projection. */
export const RestartAgentReport = Schema.Struct({
  outcome: Schema.Literals(["waiting", "snapshot", "fulfilled", "rejected"]),
  revision: Schema.optionalKey(Schema.String),
  status: Schema.optionalKey(Schema.String),
  runs: Schema.optionalKey(Schema.Array(Schema.String)),
  assistant: Schema.optionalKey(Schema.Array(Schema.Json)),
  terminal: Schema.optionalKey(Schema.Array(Schema.Json)),
});
