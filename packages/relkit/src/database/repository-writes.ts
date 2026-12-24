/**
 * The write methods of the built-in repository. Each runs through the session's `write`, so it
 * joins the invocation's transaction in its own savepoint once sessions are bound to invocations.
 * `update` and `upsert` are one `… returning` statement on Postgres and SQLite; `delete` reads the
 * row first so it can return it. Bulk methods run one statement outside MikroORM's unit of work,
 * then clear the rows the session loaded, so a later read returns current values.
 */
import { LockMode } from "@mikro-orm/core";
import type { SqlEntityManager } from "@mikro-orm/sql";
import type { EntityRuntime } from "./define-entity.types.js";
import type { AnyField } from "./fields.types.js";
import {
  bulkFilter,
  keyFilter,
  mysqlUpsertKeys,
  readFilter,
  type FilterRecord,
} from "./repository-keys.js";
import { toRow, type PlainRow, type RuntimeRepository } from "./repository.js";
import type { RepositoryBinding } from "./session.types.js";
import { mongoUpsert } from "./repository-mongo.js";
import { withActiveFilters } from "./entity-filters.js";

/**
 * The `filters` option of a write's statements: the params of `database.withFilters`.
 * @param binding - The entity and its session.
 * @returns The option, empty when the context sets none.
 */
function filtered(binding: RepositoryBinding): { readonly filters?: never } {
  return binding.filters === undefined ? {} : { filters: binding.filters as never };
}

/** The data of an insert or update as the run time sees it. */
type DataRecord = Record<string, FilterRecord[string]>;

/**
 * Fills the generated and default values an insert left out, so a bulk insert writes whole rows.
 * @param record - The entity.
 * @param data - The insert values.
 * @returns A new record with them filled.
 */
function withGenerated(record: EntityRuntime, data: DataRecord): DataRecord {
  const result: DataRecord = { ...data };
  for (const [name, entry] of Object.entries(record.fields)) {
    if (typeof entry === "function" || result[name] !== undefined) continue;
    const spec = (entry as AnyField).spec;
    if (spec.generated === "uuid") result[name] = crypto.randomUUID();
    else if (spec.generated === "now" || spec.generated === "now-update") result[name] = new Date();
    else if (typeof spec.default === "function")
      result[name] = spec.default() as DataRecord[string];
    else if (spec.default !== undefined) result[name] = spec.default;
    else if (spec.nullable) result[name] = null;
  }
  return result;
}

/**
 * Adds `updatedAt` of `t.timestamps()` to an update that does not set it.
 * @param record - The entity.
 * @param data - The update values.
 * @returns A new record.
 */
function withUpdatedAt(record: EntityRuntime, data: DataRecord): DataRecord {
  const result: DataRecord = { ...data };
  for (const [name, entry] of Object.entries(record.fields))
    if (
      typeof entry !== "function" &&
      (entry as AnyField).spec.generated === "now-update" &&
      result[name] === undefined
    )
      result[name] = new Date();
  return result;
}

/**
 * The names a row holds: plain fields and `belongsTo` relations.
 * @param record - The entity.
 * @returns The property names a `returning` clause lists.
 */
function rowFields(record: EntityRuntime): string[] {
  return Object.entries(record.fields)
    .filter(
      ([, entry]) =>
        typeof entry !== "function" ||
        (entry as () => { relation: string })().relation === "belongsTo",
    )
    .map(([name]) => name);
}

/**
 * Runs an update or upsert query and returns its first row.
 * @param em - The session's entity manager.
 * @param query - A query builder whose `returning` lists the row's fields.
 * @returns The row, or null.
 */
async function firstReturned(query: {
  execute(mode: "all"): Promise<PlainRow[]>;
}): Promise<PlainRow | null> {
  const rows = await query.execute("all");
  return rows[0] === undefined ? null : { ...rows[0] };
}

/**
 * `update` on one key: one `update … returning` statement, or an update and a read on MySQL and
 * MongoDB.
 * @param binding - The entity and its session.
 * @param em - The session's entity manager.
 * @param where - The key.
 * @param data - The new values.
 * @returns The updated row, or null.
 */
async function updateOne(
  binding: RepositoryBinding,
  em: SqlEntityManager,
  where: FilterRecord,
  data: DataRecord,
) {
  const { record, schema, session } = binding;
  const values = withUpdatedAt(record, data);
  if (Object.keys(values).length === 0)
    return toRow(
      await em.findOne(schema, where, { disableIdentityMap: true, ...filtered(binding) }),
    );
  if (session.dialect === "mysql" || session.dialect === "mongo") {
    if ((await em.nativeUpdate(schema, where, values, filtered(binding))) === 0) return null;
    const key = Object.fromEntries(
      Object.keys(where).map((name) => [name, values[name] ?? where[name]]),
    );
    return toRow(await em.findOne(schema, key, { disableIdentityMap: true }));
  }
  const query = em
    .createQueryBuilder(schema)
    .update(values)
    // A query builder statement skips MikroORM's filters, so the active ones join its where.
    .where(withActiveFilters(record, where, binding.filters) as never)
    .returning(rowFields(record) as never);
  return firstReturned(query as never);
}

/**
 * `upsert` on one key: one `insert … on conflict … do update … returning` statement.
 * @param binding - The entity and its session.
 * @param em - The session's entity manager.
 * @param args - The key, the insert values and the update values.
 * @returns The row.
 */
async function upsertOne(
  binding: RepositoryBinding,
  em: SqlEntityManager,
  args: { readonly where: FilterRecord; readonly create: DataRecord; readonly update: DataRecord },
) {
  const { record, schema, session } = binding;
  const names = keyFilter(record, args.where, "RELKIT_DB_UPSERT_KEY");
  if (session.dialect === "mysql") mysqlUpsertKeys(record, names, args.create);
  const update = withUpdatedAt(record, args.update);
  if (session.dialect === "mongo")
    return mongoUpsert(
      em,
      schema,
      args.where,
      withGenerated(record, { ...args.create, ...args.where }),
      update,
    );
  // An empty update still needs a `do update` clause, so the existing row is returned.
  const merge = Object.keys(update).length > 0 ? update : { [names[0]!]: args.where[names[0]!] };
  const query = em
    .createQueryBuilder(schema)
    .insert(withGenerated(record, { ...args.create, ...args.where }) as never)
    .onConflict(names as never)
    .merge(merge as never);
  if (session.dialect === "mysql") {
    await query.execute();
    // A transaction's plain read misses a row that another one stored since and this left as it was.
    const current = em.isInTransaction() ? { lockMode: LockMode.PESSIMISTIC_WRITE } : {};
    return toRow(await em.findOne(schema, args.where, { disableIdentityMap: true, ...current }));
  }
  return firstReturned(query.returning(rowFields(record) as never) as never);
}

/**
 * Builds the write methods.
 * @param binding - The entity and its session.
 * @returns `insert`, `insertMany`, `update`, `updateMany`, `upsert`, `delete` and `deleteMany`.
 */
export function writeMethods(binding: RepositoryBinding): RuntimeRepository {
  const { record, schema, session } = binding;
  const bulk = async <Value>(run: (em: SqlEntityManager) => Promise<Value>) => {
    const result = await session.write(run);
    session.clear();
    return result;
  };
  return {
    insert: ({ data }: { data: DataRecord }) =>
      session.write(async (em) => {
        const entity = em.create(schema, withGenerated(record, data) as never);
        await em.persist(entity).flush();
        const row = toRow(entity);
        em.clear();
        return row;
      }),
    insertMany: ({ data }: { data: readonly DataRecord[] }) =>
      data.length === 0
        ? Promise.resolve(0)
        : bulk(
            async (em) =>
              (await em.insertMany(schema, data.map((row) => withGenerated(record, row)) as never))
                .length,
          ),
    update: async ({ where, data }: { where: FilterRecord; data: DataRecord }) => {
      keyFilter(record, where, "RELKIT_DB_WRITE_KEY");
      return session.write((em) => updateOne(binding, em, where, data));
    },
    updateMany: async ({ where, data }: { where: FilterRecord; data: DataRecord }) => {
      const filter = readFilter(bulkFilter(record, where), record.name);
      return bulk((em) =>
        em.nativeUpdate(schema, filter, withUpdatedAt(record, data), filtered(binding)),
      );
    },
    upsert: async (args: { where: FilterRecord; create: DataRecord; update: DataRecord }) => {
      // The key is checked before the write opens anything.
      keyFilter(record, args.where, "RELKIT_DB_UPSERT_KEY");
      return session.write((em) => upsertOne(binding, em, args));
    },
    delete: async ({ where }: { where: FilterRecord }) => {
      keyFilter(record, where, "RELKIT_DB_WRITE_KEY");
      return session.write(async (em) => {
        const options = filtered(binding);
        const row = toRow(
          await em.findOne(schema, where, { disableIdentityMap: true, ...options }),
        );
        if (row !== null) await em.nativeDelete(schema, where, options);
        return row;
      });
    },
    deleteMany: async ({ where }: { where: FilterRecord }) => {
      const filter = readFilter(bulkFilter(record, where), record.name);
      return bulk((em) => em.nativeDelete(schema, filter, filtered(binding)));
    },
  } as RuntimeRepository;
}
