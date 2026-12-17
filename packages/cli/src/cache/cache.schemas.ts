/**
 * The format of `.relkit/cache` (design D2). `index.json` is the only entry point: it names one
 * entry per check mode, and each entry names its payload under `results/` by the SHA-256 of the
 * payload's bytes. Every file is parsed with these schemas before use; nothing in the cache is
 * trusted to be well formed.
 */
import { Schema } from "effect";
import { LoadedToolingConfigSchema } from "../compiler/index.js";
import {
  cachedSeedSchema,
  diagnosticSchema,
  generatedOutputsSchema,
} from "../commands/dev-check.schemas.js";

/** The format version this CLI writes and reads; an index of another version is a miss. */
export const CACHE_FORMAT = 1;

/** One stored check result, as the index records it. */
export const cacheEntrySchema = Schema.Struct({
  /** Format version, RelKit build identity, runtime and project root (design D3, items 1 to 3). */
  identity: Schema.String,
  /** Digest of the mode and of every input file of the check (design D3, items 4 to 6). */
  inputs: Schema.String,
  /** The environment the check read: names only, and one digest over names and values. */
  environment: Schema.Struct({
    names: Schema.Array(Schema.String),
    digest: Schema.String,
  }),
  /** SHA-256 of the payload's bytes, which is also its file name under `results/`. */
  payload: Schema.String,
  /** Number of input files the digest covers, for the cache line of the output. */
  files: Schema.Number,
});

/** The cache index: its format version and one entry per check mode. */
export const cacheIndexSchema = Schema.Struct({
  format: Schema.Number,
  entries: Schema.Record(Schema.String, cacheEntrySchema),
});

/** One file the check wrote beside its generated artifacts, relative to the project root. */
const cachedWriteSchema = Schema.Struct({ path: Schema.String, text: Schema.String });

export { cachedSeedSchema };

/**
 * A check result before its type-check: what the check derived from the sources. Publishing it
 * (check levels, the type-check, writing the artifacts) runs on a hit as it does on a miss.
 */
export const cachedCheckSchema = Schema.Struct({
  diagnostics: Schema.Array(diagnosticSchema),
  outputs: generatedOutputsSchema,
  graphHash: Schema.optionalKey(Schema.String),
  config: LoadedToolingConfigSchema,
  /** Declaration registries and route checks the check wrote before publishing. */
  writes: Schema.Array(cachedWriteSchema),
  /** The development check worker's seed, when the check evaluated every module in one pass. */
  seed: Schema.optionalKey(cachedSeedSchema),
});

/** Parses an index from its JSON text. */
export const cacheIndexJson = Schema.fromJsonString(cacheIndexSchema);

/** Parses a stored check from its JSON text. */
export const cachedCheckJson = Schema.fromJsonString(cachedCheckSchema);
