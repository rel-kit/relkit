import { Schema } from "effect";
import { LoadedToolingConfigSchema } from "../compiler/index.js";
import { failureOwnerSchema, failureSchema } from "../failure.schemas.js";
import { EvaluatorModuleResult } from "../compiler/discovery/evaluator-protocol-schema.js";

/** Data-only request admitted by the isolated compiler process. */
export const devCheckRequestSchema = Schema.Struct({
  id: Schema.Number,
  projectRoot: Schema.String,
  generationId: Schema.String,
  /** Set when the invocation asked for `--timings`: the reply carries the worker's spans. */
  timings: Schema.optionalKey(Schema.Boolean),
  /** How the worker's check uses the project cache; absent reads and stores nothing. */
  cache: Schema.optionalKey(Schema.Literals(["reuse", "refresh", "off"])),
});

/**
 * What the evaluator produced for each module of a development check, and the watch index of
 * its descriptors. A cached `relkit dev` start seeds its check worker with it, so the worker
 * evaluates nothing until a file changes (design D6). It lives under the whole result's key.
 */
export const cachedSeedSchema = Schema.Struct({
  modules: Schema.Array(EvaluatorModuleResult),
  watch: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      sourceFile: Schema.String,
      dependencies: Schema.Array(Schema.String),
    }),
  ),
});

/** The message that seeds the worker from a cached check (design D6). */
export const devCheckSeedMessageSchema = Schema.Struct({
  id: Schema.Number,
  seed: Schema.Struct({
    projectRoot: Schema.String,
    modules: cachedSeedSchema.fields.modules,
    watch: cachedSeedSchema.fields.watch,
    hashes: Schema.Array(Schema.String),
  }),
});

/** One span the worker recorded, measured from the invocation's shared origin. */
const timingSpan = Schema.Struct({
  id: Schema.Number,
  name: Schema.String,
  start: Schema.Number,
  duration: Schema.Number,
  parent: Schema.optionalKey(Schema.Number),
  detail: Schema.optionalKey(Schema.String),
});

const location = Schema.Struct({
  file: Schema.String,
  line: Schema.Number,
  column: Schema.Number,
  message: Schema.optionalKey(Schema.String),
  descriptorId: Schema.optionalKey(Schema.String),
});

/** One diagnostic as a check result carries it. */
export const diagnosticSchema = Schema.Struct({
  code: Schema.String,
  severity: Schema.Literals(["info", "warning", "error"]),
  message: Schema.String,
  file: Schema.optionalKey(Schema.String),
  line: Schema.optionalKey(Schema.Number),
  column: Schema.optionalKey(Schema.Number),
  descriptorId: Schema.optionalKey(Schema.String),
  related: Schema.optionalKey(Schema.Array(location)),
  suggestion: Schema.optionalKey(Schema.String),
  documentationPath: Schema.optionalKey(Schema.String),
  found: Schema.optionalKey(Schema.String),
  expected: Schema.optionalKey(Schema.String),
  owner: Schema.optionalKey(failureOwnerSchema),
  causes: Schema.optionalKey(Schema.Array(failureSchema)),
});

/** The generated files of a check, by artifact. */
export const generatedOutputsSchema = Schema.Struct({
  graph: Schema.String,
  manifest: Schema.String,
  runtimeActivation: Schema.String,
  runtimeIntegrations: Schema.String,
  runtimeIntegrationImports: Schema.String,
  diagnostics: Schema.String,
  jobsManifest: Schema.optionalKey(Schema.String),
  openapi: Schema.String,
  client: Schema.String,
  contract: Schema.String,
  clientContract: Schema.String,
  clientRegistry: Schema.String,
  clientManifest: Schema.String,
});

/** Complete response record accepted at the private IPC boundary. */
export const devCheckResponseSchema = Schema.Union([
  Schema.Struct({ id: Schema.Number, error: failureSchema }),
  Schema.Struct({
    id: Schema.Number,
    reimported: Schema.optionalKey(Schema.Array(Schema.String)),
    timings: Schema.optionalKey(Schema.Array(timingSpan)),
    result: Schema.Struct({
      ok: Schema.Boolean,
      activatable: Schema.Boolean,
      projectRoot: Schema.String,
      generatedDirectory: Schema.String,
      graphHash: Schema.optionalKey(Schema.String),
      diagnostics: Schema.Array(diagnosticSchema),
      outputs: generatedOutputsSchema,
      config: Schema.optionalKey(LoadedToolingConfigSchema),
    }),
  }),
]);
