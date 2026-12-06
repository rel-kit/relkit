/**
 * The schema side of vector search on Postgres with pgvector: the column type of `t.vector`, the
 * HNSW index of a vector index, and the dimension limit of an index. Nothing here loads MikroORM,
 * so `relkit check` reads entity files without the ORM; MikroORM's `Type` is passed in.
 */
import type { EntityRuntime, VectorIndex } from "./define-entity.types.js";
import type { FieldSpec } from "./fields.types.js";

/** pgvector's largest HNSW index at full precision; `halfvec` takes 4,000. */
export const FULL_PRECISION_INDEX_LIMIT = 2_000;

/** The operator and the operator class of each distance metric. */
export const METRICS = {
  cosine: { operator: "<=>", ops: "cosine_ops" },
  l2: { operator: "<->", ops: "l2_ops" },
  inner: { operator: "<#>", ops: "ip_ops" },
} as const;

/** The base class MikroORM custom types extend, passed in so entity files never load the ORM. */
export type TypeBase = abstract new () => {
  convertToDatabaseValue(value: unknown): unknown;
  convertToJSValue(value: unknown): unknown;
  getColumnType(prop: object): string;
};

/**
 * Builds the MikroORM type of one vector field: `vector(n)` or `halfvec(n)`, written in pgvector's
 * text form `[1,2,3]` and read back as numbers.
 * @param Base - MikroORM's `Type`.
 * @param spec - The field.
 * @returns The custom type instance.
 */
export function vectorType(Base: TypeBase, spec: FieldSpec): object {
  const column = `${spec.half === true ? "halfvec" : "vector"}(${spec.dimensions})`;
  class VectorType extends (Base as new () => {
    convertToDatabaseValue(value: unknown): unknown;
    convertToJSValue(value: unknown): unknown;
    getColumnType(prop: object): string;
  }) {
    override convertToDatabaseValue(value: unknown): unknown {
      return Array.isArray(value) ? `[${value.join(",")}]` : value;
    }
    override convertToJSValue(value: unknown): unknown {
      if (typeof value !== "string") return value;
      return value.slice(1, -1) === "" ? [] : value.slice(1, -1).split(",").map(Number);
    }
    override getColumnType(): string {
      return column;
    }
  }
  return new VectorType();
}

/**
 * The statement that creates a vector index; MikroORM writes it into the migration.
 * @param record - The entity.
 * @param index - The vector index.
 * @param column - The vector field's column name.
 * @returns The index name and its `create index` statement.
 */
export function vectorIndexSql(
  record: EntityRuntime,
  index: VectorIndex,
  column: string,
): { readonly name: string; readonly expression: string } {
  const spec = (record.fields[index.on] as { spec: FieldSpec }).spec;
  const name = `${record.table}_${column}_idx`;
  const ops = `${spec.half === true ? "halfvec" : "vector"}_${METRICS[index.distance].ops}`;
  return {
    name,
    expression: `create index "${name}" on "${record.table}" using hnsw ("${column}" ${ops})`,
  };
}

/**
 * Rejects an indexed full-precision vector longer than pgvector's HNSW limit.
 * @param name - The entity name.
 * @param field - The field name.
 * @param spec - The field.
 * @throws TypeError naming the field and `{ precision: "half" }`.
 */
export function assertIndexable(name: string, field: string, spec: FieldSpec): void {
  if (spec.half !== true && (spec.dimensions ?? 0) > FULL_PRECISION_INDEX_LIMIT)
    throw new TypeError(
      `Entity ${name} indexes vector field "${field}" of ${spec.dimensions} dimensions; pgvector indexes at most ${FULL_PRECISION_INDEX_LIMIT} at full precision: declare t.vector(${spec.dimensions}, { precision: "half" })`,
    );
}
