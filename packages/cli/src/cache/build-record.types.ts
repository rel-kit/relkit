/** Contracts of the build record, `.relkit/cache/build.json` (design D11). */
import type { Schema } from "effect";
import type { buildRecordSchema } from "./build-record.schemas.js";

/** One recorded build. */
export type BuildRecord = Schema.Schema.Type<typeof buildRecordSchema>;

/** Which build a record is compared with. */
export interface BuildRecordTarget {
  /** Absolute project root. */
  readonly projectRoot: string;
  /** Absolute output directory. */
  readonly buildDirectory: string;
  /** Runtime the server is built for. */
  readonly runtime: string;
  /** Configuration module relative to the root, when not `relkit.config.ts`. */
  readonly configPath?: string | undefined;
}
