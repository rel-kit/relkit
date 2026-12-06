/**
 * Vector search on MongoDB (design decision 12): the `vectorSearch` search index of each vector
 * index, which a migration creates, and `findNearest` as a `$vectorSearch` aggregation whose rows
 * carry MongoDB's own `score` (higher is closer). MongoDB filters only on fields its index declares
 * as `filter`, so a `where` field outside `filterBy` fails before anything runs. The aggregation goes
 * to the driver's collection directly, so no statement record holds the query vector, and outside
 * the invocation's transaction, which `$vectorSearch` does not run in: the index is eventually
 * consistent and sees committed documents only. The span carries dimensions, limit and metric.
 */
import type { EntitySchema } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { frameworkTrace } from "../invocation/public-trace.js";
import { databaseError } from "./database-errors.js";
import type { EntityRuntime, VectorIndex } from "./define-entity.types.js";
import type { FieldSpec } from "./fields.types.js";
import type { NearestArgs } from "./vector.js";
import { toRow } from "./repository.js";

/** MongoDB's similarity function of each distance metric. */
const SIMILARITY = { cosine: "cosine", l2: "euclidean", inner: "dotProduct" } as const;

/** The search index of one vector index, as `createSearchIndex` takes it. */
export interface MongoSearchIndex {
  /** The collection. */
  readonly collection: string;
  /** The index name: `<collection>_<field>_vector`. */
  readonly name: string;
  readonly type: "vectorSearch";
  readonly definition: {
    readonly fields: readonly Readonly<Record<string, string | number>>[];
  };
}

/** The part of MikroORM's MongoDB connection a search uses. */
interface MongoConnectionPort {
  getCollection(name: string): {
    aggregate(pipeline: object[], options: object): { toArray(): Promise<object[]> };
  };
}

/**
 * The document field of an entity field: its pinned name, else the property name.
 * @param record - The entity.
 * @param key - The field name.
 * @returns The document field.
 */
function documentField(record: EntityRuntime, key: string): string {
  return (record.fields[key] as { spec?: FieldSpec } | undefined)?.spec?.column ?? key;
}

/**
 * The search index of a vector index.
 * @param record - The entity.
 * @param index - The vector index.
 * @returns The index name, type and definition.
 */
export function mongoSearchIndex(record: EntityRuntime, index: VectorIndex): MongoSearchIndex {
  const spec = (record.fields[index.on] as { spec: FieldSpec }).spec;
  const path = documentField(record, index.on);
  return {
    collection: record.table,
    name: `${record.table}_${path}_vector`,
    type: "vectorSearch",
    definition: {
      fields: [
        {
          type: "vector",
          path,
          numDimensions: spec.dimensions ?? 0,
          similarity: SIMILARITY[index.distance],
        },
        ...(index.filterBy ?? []).map((name) => ({
          type: "filter",
          path: documentField(record, name),
        })),
      ],
    },
  };
}

/**
 * Runs one nearest-neighbour search on MongoDB.
 * @param em - The session's entity manager, on MongoDB.
 * @param record - The entity.
 * @param schema - The entity's MikroORM schema.
 * @param args - The field, the query vector, the filter and the limit.
 * @returns The rows, nearest first, each with its `score`.
 * @throws DatabaseError `RELKIT_DB_VECTOR_FIELD`.
 */
export async function findNearestMongo(
  em: SqlEntityManager,
  record: EntityRuntime,
  schema: EntitySchema,
  args: NearestArgs,
): Promise<Record<string, unknown>[]> {
  const fail = (message: string) => databaseError("RELKIT_DB_VECTOR_FIELD", message, record.name);
  const index = record.vectorIndexes.find((entry) => entry.on === args.field);
  const spec = (record.fields[args.field] as { spec?: FieldSpec } | undefined)?.spec;
  if (spec?.kind !== "vector" || index === undefined)
    throw fail(`${record.name}.${String(args.field)} is not a vector field with a vector index`);
  if (!Array.isArray(args.to) || args.to.length !== spec.dimensions)
    throw fail(`${record.name}.${args.field} takes vectors of ${spec.dimensions} numbers`);
  const limit = args.limit ?? 10;
  if (!Number.isInteger(limit) || limit < 1 || limit > 1_000)
    throw fail(`${record.name} findNearest limit must be 1 to 1000`);
  const where = args.where ?? {};
  const undeclared = Object.keys(where).filter((key) => !(index.filterBy ?? []).includes(key));
  if (undeclared.length > 0)
    throw fail(
      `${record.name} findNearest filters on ${undeclared.join(", ")}, which the vector index of ${args.field} does not list in filterBy`,
    );
  frameworkTrace.setAttributes({
    "relkit.database.vector.dimensions": spec.dimensions ?? 0,
    "relkit.database.vector.limit": limit,
    "relkit.database.vector.metric": index.distance,
  });
  const search = mongoSearchIndex(record, index);
  const filter = Object.fromEntries(
    Object.entries(where).map(([key, value]) => [documentField(record, key), value]),
  );
  const connection = em.getConnection() as unknown as MongoConnectionPort;
  const documents = (await connection
    .getCollection(search.collection)
    .aggregate(
      [
        {
          $vectorSearch: {
            index: search.name,
            path: documentField(record, index.on),
            queryVector: [...args.to],
            numCandidates: Math.min(10_000, limit * 20),
            limit,
            ...(Object.keys(filter).length === 0 ? {} : { filter }),
          },
        },
        { $addFields: { __relkit_score: { $meta: "vectorSearchScore" } } },
      ],
      {},
    )
    .toArray()) as Record<string, unknown>[];
  return documents.map(({ __relkit_score: score, ...document }) => ({
    ...toRow(em.map(schema, document, { refresh: true } as never) as object),
    score: Number(score),
  }));
}

/**
 * The search indexes of a service's vector indexes, for the migration that creates them.
 * @param entities - The service's entities.
 * @returns One search index per vector index.
 */
export function mongoSearchIndexes(
  entities: readonly EntityRuntime[],
): readonly MongoSearchIndex[] {
  return entities.flatMap((record) =>
    record.vectorIndexes.map((index) => mongoSearchIndex(record, index)),
  );
}
