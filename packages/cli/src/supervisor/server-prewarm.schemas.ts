/** The report the development server process started early sends once it has imported. */
import { Schema } from "effect";

/** The stamp of each project file the imports loaded, and the environment they ran with. */
export const prewarmImportedSchema = Schema.Struct({
  stamps: Schema.Record(Schema.String, Schema.String),
  env: Schema.Record(Schema.String, Schema.String),
  /** Variables read through `process.env` during the imports; `*` when they were listed. */
  read: Schema.Array(Schema.String),
});

export type PrewarmImported = typeof prewarmImportedSchema.Type;

const prewarmMessageSchema = Schema.Struct({ relkitPrewarmImported: prewarmImportedSchema });

/** Decodes one IPC message of the process; other messages are none. */
export const decodePrewarmMessage = Schema.decodeUnknownOption(prewarmMessageSchema);
