/**
 * Schema snapshots from the evaluator are validated once per content: a snapshot whose content
 * hash was seen reuses the verdict, a changed schema carries a new hash and is validated again,
 * and a snapshot without a hash is always validated.
 */
import { createHash } from "node:crypto";
import { expect, test } from "bun:test";
import {
  schema,
  schemaSnapshotVerdictStats,
} from "../../src/compiler/normalize-schema-projection.js";

/**
 * Builds an evaluator snapshot of one object schema, hashed as the evaluator hashes it.
 * @param property - Name of the schema's only property.
 * @returns A fresh snapshot object, as each check receives over IPC.
 */
function snapshot(property: string): Record<string, unknown> {
  const jsonSchema = { type: "object", properties: { [property]: { type: "string" } } };
  const hash = createHash("sha256").update(JSON.stringify(jsonSchema)).digest("hex");
  return { $relkit: "schema", jsonSchema, contractHash: `sha256:${hash}` };
}

/** Counts the validations and reuses one call makes. */
function counted(run: () => unknown): { readonly hits: number; readonly misses: number } {
  const before = schemaSnapshotVerdictStats();
  run();
  const after = schemaSnapshotVerdictStats();
  return { hits: after.hits - before.hits, misses: after.misses - before.misses };
}

test("an unchanged schema reuses its verdict and a changed one is validated again", () => {
  const first = snapshot("cacheTestName");
  let result: ReturnType<typeof schema> | undefined;
  expect(counted(() => (result = schema(first, "input")))).toEqual({ hits: 0, misses: 1 });
  expect(result?.ok).toBe(true);

  // The next save sends equal content in new objects.
  expect(counted(() => (result = schema(snapshot("cacheTestName"), "input")))).toEqual({
    hits: 1,
    misses: 0,
  });
  expect(result).toEqual(schema(first, "input"));

  // A changed schema has another hash, so its verdict is not reused.
  expect(counted(() => (result = schema(snapshot("cacheTestRenamed"), "input")))).toEqual({
    hits: 0,
    misses: 1,
  });
  expect(result?.ok && result.schema).toEqual({
    type: "object",
    properties: { cacheTestRenamed: { type: "string" } },
  });
});

test("the direction is part of the key", () => {
  schema(snapshot("cacheTestDirection"), "input");
  expect(counted(() => schema(snapshot("cacheTestDirection"), "output"))).toEqual({
    hits: 0,
    misses: 1,
  });
});

test("a snapshot without a content hash is always validated", () => {
  const unhashed = () => ({ $relkit: "schema", jsonSchema: { type: "string" } });
  schema(unhashed(), "input");
  expect(counted(() => schema(unhashed(), "input"))).toEqual({ hits: 0, misses: 1 });
});

test("a projection that is not JSON is refused, and the refusal is reused for that content", () => {
  const broken = () => ({
    $relkit: "schema",
    jsonSchema: { type: "object", default: Number.NaN },
    contractHash: "sha256:cache-test-not-json",
  });
  expect(schema(broken(), "input").ok).toBe(false);
  let result: ReturnType<typeof schema> | undefined;
  expect(counted(() => (result = schema(broken(), "input")))).toEqual({ hits: 1, misses: 0 });
  expect(result?.ok).toBe(false);
});
