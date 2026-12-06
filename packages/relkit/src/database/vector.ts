/**
 * `findNearest` on Postgres with pgvector. A search excludes rows without a vector, orders by the
 * index's distance operator and returns each row with its `distance` (lower is closer). When it
 * filters, it turns on pgvector's iterative scan with `set local` for that statement and back to
 * the default after it, inside the invocation's transaction or one of its own, so a filtered search
 * is not cut short and no setting stays on a pooled connection. The vector itself is never
 * recorded: the span carries its dimensions, the limit and the distance metric.
 */
import { raw, wrap, type EntitySchema } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import { frameworkTrace } from "../invocation/public-trace.js";
import { databaseError } from "./database-errors.js";
import type { EntityRuntime } from "./define-entity.types.js";
import type { FieldSpec } from "./fields.types.js";
import { METRICS } from "./vector-schema.js";

/** The pgvector version an iterative scan needs. */
const ITERATIVE_SCAN = [0, 8, 0] as const;
/** Where the query vector goes in the built statement. */
const MARKER = "__relkit_query_vector__";

/** The arguments of `findNearest`. */
export interface NearestArgs {
  readonly field: string;
  readonly to: readonly number[];
  readonly where?: Readonly<Record<string, unknown>>;
  readonly limit?: number;
}

/** The pgvector version of each entity manager's database, read once. */
const versions = new WeakMap<object, Promise<string>>();

/**
 * Runs one nearest-neighbour search.
 * @param em - The session's entity manager.
 * @param record - The entity.
 * @param schema - The entity's MikroORM schema.
 * @param args - The field, the query vector, the filter and the limit.
 * @returns The rows, nearest first, each with its `distance`.
 * @throws DatabaseError `RELKIT_DB_VECTOR_FIELD` or `RELKIT_DB_VECTOR_VERSION`.
 */
export async function findNearest(
  em: SqlEntityManager,
  record: EntityRuntime,
  schema: EntitySchema,
  args: NearestArgs,
): Promise<Record<string, unknown>[]> {
  const index = record.vectorIndexes.find((entry) => entry.on === args.field);
  const spec = (record.fields[args.field] as { spec?: FieldSpec } | undefined)?.spec;
  if (spec?.kind !== "vector" || index === undefined)
    throw fieldError(
      record,
      `${record.name}.${String(args.field)} is not a vector field with a vector index`,
    );
  if (!Array.isArray(args.to) || args.to.length !== spec.dimensions)
    throw fieldError(
      record,
      `${record.name}.${args.field} takes vectors of ${spec.dimensions} numbers`,
    );
  const limit = args.limit ?? 10;
  if (!Number.isInteger(limit) || limit < 1 || limit > 1_000)
    throw fieldError(record, `${record.name} findNearest limit must be 1 to 1000`);
  frameworkTrace.setAttributes({
    "relkit.database.vector.dimensions": spec.dimensions ?? 0,
    "relkit.database.vector.limit": limit,
    "relkit.database.vector.metric": index.distance,
  });
  const filtered = args.where !== undefined && Object.keys(args.where).length > 0;
  if (filtered) await assertIterativeScan(em, record.name);
  const column = em.getMetadata().get(schema.meta.class as never).properties[args.field]!
    .fieldNames[0]!;
  const vector = `[${args.to.join(",")}]`;
  const cast = spec.half === true ? "halfvec" : "vector";
  // The query vector is a bound parameter, so no statement record holds it: the builder writes a
  // marker where it goes, and the marker becomes a placeholder.
  const distance = `"e"."${column}" ${METRICS[index.distance].operator} ${MARKER}`;
  const search = async (inner: SqlEntityManager) => {
    const builder = inner
      .createQueryBuilder(schema, "e")
      .select(["*", raw(`${distance} as "distance"`)] as never)
      .where({ ...(args.where ?? {}), [args.field]: { $ne: null } } as never)
      .orderBy({ [raw(distance)]: "asc" } as never)
      .limit(limit);
    const params = builder.getParams() as unknown[];
    // The select marker comes before every parameter; the order marker before the limit's.
    const text = builder.getQuery().replaceAll(MARKER, `?::${cast}`);
    const rows = (await inner
      .getConnection()
      .execute(
        text,
        [vector, ...params.slice(0, -1), vector, ...params.slice(-1)],
        "all",
        inner.getTransactionContext(),
      )) as Record<string, unknown>[];
    // MikroORM maps the columns and converts the vector; the distance is the database's own value.
    return rows.map(({ distance: value, ...columns }) => ({
      ...(wrap(inner.map(schema, columns, { refresh: true } as never)).toObject() as object),
      distance: Number(value),
    }));
  };
  if (!filtered) return search(em);
  // `set local` needs a transaction: the invocation's, or one of its own outside an invocation.
  const scoped = async (inner: SqlEntityManager) => {
    const context = inner.getTransactionContext();
    const connection = inner.getConnection();
    await connection.execute("set local hnsw.iterative_scan = strict_order", [], "run", context);
    try {
      return await search(inner);
    } finally {
      await connection.execute("set local hnsw.iterative_scan to default", [], "run", context);
    }
  };
  return em.getTransactionContext() === undefined ? em.transactional(scoped) : scoped(em);
}

/**
 * A `RELKIT_DB_VECTOR_FIELD` failure.
 * @param record - The entity.
 * @param message - What is wrong.
 * @returns The error.
 */
function fieldError(record: EntityRuntime, message: string) {
  return databaseError("RELKIT_DB_VECTOR_FIELD", message, record.name);
}

/**
 * Reads the installed pgvector version once and fails when it has no iterative scan.
 * @param em - The session's entity manager.
 * @param entity - The entity name, for the message.
 * @throws DatabaseError `RELKIT_DB_VECTOR_VERSION` naming both versions.
 */
async function assertIterativeScan(em: SqlEntityManager, entity: string): Promise<void> {
  const key = em.getConnection();
  let pending = versions.get(key);
  if (pending === undefined) {
    pending = em
      .getConnection()
      .execute("select extversion from pg_extension where extname = 'vector'", [], "get")
      .then((row) => String((row as { extversion?: unknown } | undefined)?.extversion ?? "0"));
    versions.set(key, pending);
  }
  const installed = await pending;
  if (!supportsIterativeScan(installed))
    throw databaseError(
      "RELKIT_DB_VECTOR_VERSION",
      `${entity} findNearest with where needs pgvector ${ITERATIVE_SCAN.join(".")} or later; this database has ${installed}`,
      entity,
    );
}

/**
 * Whether a pgvector version has the iterative index scan.
 * @param version - The installed version, such as `0.7.4`.
 * @returns True from 0.8.0.
 */
export function supportsIterativeScan(version: string): boolean {
  const parts = version.split(".").map((part) => Number.parseInt(part, 10) || 0);
  for (let position = 0; position < ITERATIVE_SCAN.length; position += 1) {
    const difference = (parts[position] ?? 0) - ITERATIVE_SCAN[position]!;
    if (difference !== 0) return difference > 0;
  }
  return true;
}
