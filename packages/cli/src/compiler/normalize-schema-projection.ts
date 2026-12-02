import type {
  SchemaDirection,
  SchemaResult,
  SchemaSnapshot,
} from "./normalize-schema-projection.types.js";
export type { SchemaDirection, SchemaResult } from "./normalize-schema-projection.types.js";
import { createHash } from "node:crypto";
import { canonicalJson, type JsonValue, canCarryStandardSchema } from "relkit/contracts";
import {
  getJsonSchemaEffect,
  getSchemaMetadataEffect,
  isSchemaTransformedEffect,
  schemaLibraryVersion,
  SchemaProjectorLive,
  type StandardSchemaV1,
} from "relkit/schema";
import { isRecord, json } from "./normalize-utils.js";
import { Effect, Result } from "effect";
import { runCompilerSync } from "./compatibility.js";
import { observeCompiler } from "./observability.js";

/**
 * Projects live validators or data-only evaluator markers into a directional contract.
 * @param value - Standard Schema validator or evaluator snapshot.
 * @param direction - Wire direction; legacy retains the public projection selection.
 * @returns A lazy effect yielding projection evidence or an unavailable result.
 * @remarks Only typed projection failures become unavailable evidence; defects propagate.
 * Snapshot markers never become executable validators. Projection uses SchemaProjectorLive.
 * @see {@link normalizeCompilationEffect} for shared lazy composition and the execution boundary.
 */
export const schemaEffect = Effect.fn("Compiler.schema")(
  function* (
    value: unknown,
    direction: SchemaDirection = "legacy",
  ): Effect.fn.Return<SchemaResult> {
    if (isSchemaSnapshot(value)) return snapshotResult(value, direction);
    if (!isSchema(value))
      return { ok: false, reason: "value is not a Standard Schema v1 validator" };
    const selected = yield* getJsonSchemaEffect(
      value,
      direction === "legacy" ? undefined : { direction },
    ).pipe(Effect.provide(SchemaProjectorLive), Effect.result);
    if (Result.isFailure(selected)) return { ok: false, reason: selected.failure.reason };
    const input = yield* getJsonSchemaEffect(value, { direction: "input" }).pipe(
      Effect.provide(SchemaProjectorLive),
      Effect.result,
    );
    const output = yield* getJsonSchemaEffect(value, { direction: "output" }).pipe(
      Effect.provide(SchemaProjectorLive),
      Effect.result,
    );
    const transformed = yield* isSchemaTransformedEffect(value);
    const metadata = yield* getSchemaMetadataEffect(value);
    const standard = value["~standard"];
    const version = schemaLibraryVersion(standard.vendor);
    const library = version === undefined ? undefined : { vendor: standard.vendor, version };
    return {
      ok: true,
      schema: selected.success,
      ...(Result.isSuccess(input) ? { inputSchema: input.success } : {}),
      ...(Result.isSuccess(output) ? { outputSchema: output.success } : {}),
      contractHash: hashContract({
        input: Result.isSuccess(input) ? input.success : null,
        output: Result.isSuccess(output) ? output.success : null,
        direction,
        transformed,
        vendor: standard.vendor,
        validator: standard.validate.toString(),
        ...(library === undefined ? {} : { library }),
      }),
      transformed,
      refined: metadata?.refined === true,
      ...(library === undefined ? {} : { library }),
    };
  },
  (effect) => observeCompiler("normalization", "schema", effect, () => ({ schemas: 1 })),
);

/**
 * Projects schema evidence at the synchronous compiler boundary.
 * @param value - Validator or evaluator snapshot.
 * @param direction - Selected wire direction.
 * @returns Directional schema evidence or an unavailable result.
 * @see {@link schemaEffect} for lazy projection and recovery.
 */
export function schema(value: unknown, direction: SchemaDirection = "legacy"): SchemaResult {
  return runCompilerSync(schemaEffect(value, direction));
}

/**
 * Recognizes the Standard Schema v1 validation capability.
 * @param value - Declared metadata inspected without coercion.
 * @returns True when the value exposes the Standard Schema v1 validation capability.
 */
export function isSchema(value: unknown): value is StandardSchemaV1 {
  return (
    canCarryStandardSchema(value) &&
    isRecord(value["~standard"]) &&
    value["~standard"].version === 1 &&
    typeof value["~standard"].validate === "function"
  );
}

/**
 * Reads a projected schema's executable compatibility hash.
 * @param result - Caller-owned collection or projection evidence.
 * @returns The executable compatibility hash, or undefined when unavailable.
 */
export function schemaHash(result: SchemaResult): string | undefined {
  return result.contractHash;
}

/**
 * Selects directional JSON Schema evidence from an evaluator snapshot.
 * @param value - Declared metadata inspected without coercion.
 * @param direction - Selected input, output, or legacy wire direction.
 * @returns Directional projection evidence, or an unavailable reason.
 */
function snapshotResult(value: SchemaSnapshot, direction: SchemaDirection): SchemaResult {
  if (value.$relkit === "schema-unavailable") {
    return { ok: false, reason: typeof value.reason === "string" ? value.reason : "unavailable" };
  }
  const legacy = value.jsonSchema;
  const input = value.inputJsonSchema ?? legacy;
  const output = value.outputJsonSchema ?? legacy;
  const selected =
    direction === "input" ? input : direction === "output" ? output : (legacy ?? output ?? input);
  const verdict = snapshotVerdict(value, direction, selected, input, output);
  if (!verdict.selected) {
    return { ok: false, reason: "schema snapshot has no JSON Schema projection" };
  }
  const inputSchema = verdict.input ? (input as JsonValue) : undefined;
  const outputSchema = verdict.output ? (output as JsonValue) : undefined;
  return {
    ok: true,
    schema: selected as JsonValue,
    ...(inputSchema === undefined ? {} : { inputSchema }),
    ...(outputSchema === undefined ? {} : { outputSchema }),
    contractHash:
      typeof value.contractHash === "string"
        ? value.contractHash
        : hashContract({
            input: inputSchema ?? null,
            output: outputSchema ?? null,
            direction,
          }),
    ...(value.transformed === true ? { transformed: true } : {}),
    ...(value.refined === true ? { refined: true } : {}),
    ...(value.library === undefined ? {} : { library: value.library }),
  };
}

/** Whether each projection a snapshot offers for one direction is JSON. */
interface SnapshotVerdict {
  readonly selected: boolean;
  readonly input: boolean;
  readonly output: boolean;
}

/**
 * Verdicts by the evaluator's content hash and the direction. The evaluator hashes the serialized
 * projections it sends (`snapshotSchemaEffect`), so an equal hash means equal projections, and a
 * save re-validates only the schemas that changed. The cache lives as long as the process: one
 * `relkit check`, or the warm checker of one `relkit dev` session.
 */
const snapshotVerdicts = new Map<string, SnapshotVerdict>();
/** Most verdicts kept; the cache starts again empty beyond it. */
const SNAPSHOT_VERDICT_LIMIT = 10_000;
const snapshotVerdictStats = { hits: 0, misses: 0 };

/**
 * Validates a snapshot's projections, or reuses the verdict for the same content.
 * @param value - Evaluator snapshot.
 * @param direction - Selected wire direction.
 * @param selected - Projection selected for the direction.
 * @param input - Input projection.
 * @param output - Output projection.
 * @returns Whether each projection is JSON.
 */
function snapshotVerdict(
  value: SchemaSnapshot,
  direction: SchemaDirection,
  selected: unknown,
  input: unknown,
  output: unknown,
): SnapshotVerdict {
  const key =
    typeof value.contractHash === "string" ? `${value.contractHash}\0${direction}` : undefined;
  const known = key === undefined ? undefined : snapshotVerdicts.get(key);
  if (known !== undefined) {
    snapshotVerdictStats.hits += 1;
    return known;
  }
  snapshotVerdictStats.misses += 1;
  // The directions usually share one schema object; each distinct value is validated once.
  const checked = new Map<unknown, boolean>();
  const isJson = (candidate: unknown): boolean => {
    const cached = checked.get(candidate);
    if (cached !== undefined) return cached;
    const result = json(candidate);
    checked.set(candidate, result);
    return result;
  };
  const verdict = { selected: isJson(selected), input: isJson(input), output: isJson(output) };
  if (key !== undefined) {
    if (snapshotVerdicts.size >= SNAPSHOT_VERDICT_LIMIT) snapshotVerdicts.clear();
    snapshotVerdicts.set(key, verdict);
  }
  return verdict;
}

/**
 * Counts reuses of snapshot verdicts, for tests.
 * @returns Hits and misses since the process started.
 */
export function schemaSnapshotVerdictStats(): { readonly hits: number; readonly misses: number } {
  return { ...snapshotVerdictStats };
}

/**
 * Recognizes data-only evaluator schema provenance markers.
 * @param value - Declared metadata inspected without coercion.
 * @returns True when metadata carries a data-only schema provenance marker.
 */
function isSchemaSnapshot(value: unknown): value is SchemaSnapshot {
  return isRecord(value) && typeof value.$relkit === "string" && value.$relkit.startsWith("schema");
}

/**
 * Hashes canonical directional schema contract metadata.
 * @param value - Declared metadata inspected without coercion.
 * @returns A SHA-256 hash of canonical directional contract metadata.
 */
function hashContract(value: JsonValue): string {
  return `sha256:${createHash("sha256").update(canonicalJson(value), "utf8").digest("hex")}`;
}
