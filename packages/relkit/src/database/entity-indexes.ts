/**
 * Reads the `indexes` option of `defineEntity`: lists of field names become composite indexes, and
 * `{ on, type: "vector", distance }` entries become vector indexes of `t.vector` fields, checked
 * against pgvector's dimension limit so `relkit check` fails before a migration would.
 */
import type { VectorIndex } from "./define-entity.types.js";
import type { FieldMap, FieldSpec } from "./fields.types.js";
import { assertIndexable } from "./vector-schema.js";

const DISTANCES = new Set(["cosine", "l2", "inner"]);

/**
 * Splits and validates the indexes of an entity.
 * @param name - The entity name, for messages.
 * @param fields - The field map.
 * @param indexes - The authored `indexes`.
 * @returns The frozen composite and vector indexes.
 * @throws TypeError for a vector index on a field that is not a vector, an unknown distance or
 *   filter field, or a full-precision vector too long to index.
 */
export function entityIndexes(name: string, fields: FieldMap, indexes: readonly unknown[]) {
  const composite: (readonly string[])[] = [];
  const vectors: VectorIndex[] = [];
  for (const entry of indexes) {
    if (Array.isArray(entry)) {
      composite.push(Object.freeze([...(entry as string[])]));
      continue;
    }
    const index = entry as VectorIndex;
    const spec = (fields[index?.on] as { spec?: FieldSpec } | undefined)?.spec;
    if (index?.type !== "vector" || spec?.kind !== "vector")
      throw new TypeError(
        `Entity ${name} index ${JSON.stringify(entry)} must be a list of fields or { on: <t.vector field>, type: "vector", distance }`,
      );
    if (!DISTANCES.has(index.distance))
      throw new TypeError(`Entity ${name} vector index distance must be "cosine", "l2" or "inner"`);
    for (const field of index.filterBy ?? [])
      if (!(field in fields))
        throw new TypeError(`Entity ${name} vector index filterBy names unknown field "${field}"`);
    assertIndexable(name, index.on, spec);
    vectors.push(
      Object.freeze({
        on: index.on,
        type: "vector",
        distance: index.distance,
        ...(index.filterBy === undefined ? {} : { filterBy: Object.freeze([...index.filterBy]) }),
      }),
    );
  }
  return { indexes: Object.freeze(composite), vectorIndexes: Object.freeze(vectors) };
}
