/**
 * The parts of vector search that need no database: `t.vector` validates its dimensions and
 * precision, a vector index names a vector field and a known distance, the entity schema accepts
 * exactly `dimensions` numbers, and pgvector before 0.8.0 has no iterative scan.
 */
import { expect, test } from "vitest";
import { defineEntity } from "../../src/database/define-entity.js";
import { supportsIterativeScan } from "../../src/database/vector.js";

test("t.vector validates its dimensions and precision", () => {
  expect(() => defineEntity("A", (t) => ({ id: t.id(), v: t.vector(0) }))).toThrow("dimensions");
  expect(() =>
    defineEntity("B", (t) => ({ id: t.id(), v: t.vector(3, { precision: "double" as never }) })),
  ).toThrow("precision");
});

test("a vector index names a vector field, a known distance and known filter fields", () => {
  expect(() =>
    defineEntity("C", (t) => ({ id: t.id(), name: t.string() }), {
      indexes: [{ on: "name", type: "vector", distance: "cosine" } as never],
    }),
  ).toThrow("t.vector field");
  expect(() =>
    defineEntity("D", (t) => ({ id: t.id(), v: t.vector(3) }), {
      indexes: [{ on: "v", type: "vector", distance: "manhattan" as never }],
    }),
  ).toThrow("distance");
  expect(() =>
    defineEntity("E", (t) => ({ id: t.id(), v: t.vector(3) }), {
      indexes: [{ on: "v", type: "vector", distance: "l2", filterBy: ["tenant" as never] }],
    }),
  ).toThrow('unknown field "tenant"');
});

test("the entity schema takes exactly the vector's dimensions", () => {
  const Doc = defineEntity("Doc", (t) => ({ id: t.id(), v: t.vector(3) }));
  const insert = Doc.schema.insert["~standard"];
  expect(insert.validate({ v: [1, 2, 3] })).toEqual({ value: { v: [1, 2, 3] } });
  expect("issues" in (insert.validate({ v: [1, 2] }) as object)).toBe(true);
});

test("pgvector before 0.8.0 has no iterative scan", () => {
  expect(supportsIterativeScan("0.7.4")).toBe(false);
  expect(supportsIterativeScan("0.8.0")).toBe(true);
  expect(supportsIterativeScan("0.8.7")).toBe(true);
  expect(supportsIterativeScan("1.0.0")).toBe(true);
});
