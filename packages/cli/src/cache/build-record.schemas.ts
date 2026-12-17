/**
 * The format of `.relkit/cache/build.json` (design D11): what the last successful
 * `relkit build` was built from and what it wrote. The record is kept as JSON text with its
 * SHA-256 beside it, and parsed with these schemas before use, so a damaged record is a miss.
 */
import { Schema } from "effect";
import { diagnosticSchema } from "../commands/dev-check.schemas.js";

/** The hashes that identify a runtime activation (`RuntimeActivationFingerprint`). */
const activationFingerprintSchema = Schema.Struct({
  graphHash: Schema.String,
  manifestHash: Schema.String,
  jobsManifestHash: Schema.optionalKey(Schema.String),
  runtimeIntegrationsPlanHash: Schema.String,
  schemaLibrariesHash: Schema.optionalKey(Schema.String),
});

/** One build: its inputs, its type-check digest, its output files and its result. */
export const buildRecordSchema = Schema.Struct({
  /** Runtime the server was built for. */
  runtime: Schema.String,
  /** Output directory, absolute. */
  buildDirectory: Schema.String,
  /** Build identity of the production check's key. */
  identity: Schema.String,
  /** Input digest of the production check's key. */
  inputs: Schema.String,
  /** The environment the production check read: names, and one digest over names and values. */
  environment: Schema.Struct({ names: Schema.Array(Schema.String), digest: Schema.String }),
  /** The type-check digest and what it was computed from. */
  typecheck: Schema.Struct({
    identity: Schema.String,
    sources: Schema.String,
    digest: Schema.String,
    generatedDirectory: Schema.String,
    buildDirectory: Schema.optionalKey(Schema.String),
  }),
  /** One `<path relative to public/> <sha256>` line per file under the project's `public/`. */
  publicFiles: Schema.Array(Schema.String),
  /** One `<path relative to the output directory> <sha256>` line per output file, sorted. */
  files: Schema.Array(Schema.String),
  /** The successful build's result, returned again when the build is up to date. */
  result: Schema.Struct({
    graphHash: Schema.String,
    activationFingerprint: activationFingerprintSchema,
    diagnostics: Schema.Array(diagnosticSchema),
    artifacts: Schema.Array(Schema.String),
  }),
});

/** The file as written: the format, the record as JSON text, and that text's hash. */
export const buildRecordFileJson = Schema.fromJsonString(
  Schema.Struct({ format: Schema.Number, record: Schema.String, hash: Schema.String }),
);

/** The record inside the file. */
export const buildRecordJson = Schema.fromJsonString(buildRecordSchema);
