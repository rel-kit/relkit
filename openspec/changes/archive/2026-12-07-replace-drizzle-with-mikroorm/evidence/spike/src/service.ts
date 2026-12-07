/**
 * A hand-written stand-in for `defineDatabase`: one repository per entity with the seven methods
 * (findOne, findMany, insert, update, upsert, delete, transaction), plain rows out, and `extend`
 * where a built-in name replaces the method and any other key adds one.
 */
import { wrap, type EntityManager, type EntitySchema } from "@mikro-orm/core";

type Row = Record<string, unknown>;
type Where = Row;
export interface Repo {
  findOne(args: { where: Where }): Promise<Row | null>;
  findMany(args?: { where?: Where; orderBy?: { field: string; direction: "asc" | "desc" }; limit?: number; offset?: number }): Promise<Row[]>;
  insert(args: { data: Row }): Promise<Row>;
  update(args: { where: Where; data: Row }): Promise<Row | null>;
  upsert(args: { where: Where; create: Row; update: Row }): Promise<Row>;
  delete(args: { where: Where }): Promise<Row | null>;
  [extra: string]: (...args: never[]) => unknown;
}
export type Extend = (repo: Repo) => Record<string, (...args: never[]) => unknown>;
export type Db = Record<string, Repo> & { transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>; em: EntityManager };

const plain = (entity: object | null): Row | null => (entity === null ? null : (wrap(entity).toObject() as Row));

/** Today's rule: the `where` of findOne/update/delete is a complete primary or unique key. */
const assertKey = (em: EntityManager, schema: EntitySchema, where: Where) => {
  const meta = em.getMetadata().get(schema.meta.className);
  const keys = Object.keys(where).sort().join(",");
  const candidates = [
    meta.primaryKeys.map(String),
    ...(meta.serializedPrimaryKey ? [[String(meta.serializedPrimaryKey)]] : []),
    ...Object.values(meta.properties).filter((prop) => prop.unique === true).map((prop) => [prop.name]),
    ...(meta.uniques ?? []).map((unique) => [unique.properties ?? []].flat().map(String)),
  ].map((names) => names.sort().join(","));
  if (!candidates.includes(keys) || Object.values(where).some((value) => value === undefined || value === null)) {
    throw new Error(`where must be a complete primary or unique constraint: ${keys}`);
  }
};

const builtIn = (em: EntityManager, schema: EntitySchema, mongo: boolean): Repo => {
  const entity = schema as never;
  const repo: Repo = {
    async findOne({ where }) {
      assertKey(em, schema, where);
      return plain(await em.findOne(entity, where as never, { disableIdentityMap: true }));
    },
    async findMany(args = {}) {
      const limit = args.limit ?? 100;
      if (!Number.isInteger(limit) || limit < 1 || limit > 1_000) throw new Error("limit is invalid");
      const rows = await em.find(entity, (args.where ?? {}) as never, {
        limit,
        offset: args.offset,
        orderBy: args.orderBy ? ({ [args.orderBy.field]: args.orderBy.direction } as never) : undefined,
        disableIdentityMap: true,
      });
      return rows.map((row) => plain(row) as Row);
    },
    async insert({ data }) {
      const row = em.create(entity, data as never);
      await em.persist(row).flush();
      const result = plain(row) as Row;
      em.clear();
      return result;
    },
    async update({ where, data }) {
      assertKey(em, schema, where);
      const changed = await em.nativeUpdate(entity, where as never, data as never);
      if (changed === 0) return null;
      const key = Object.fromEntries(Object.keys(where).map((name) => [name, name in data ? data[name] : where[name]]));
      return plain(await em.findOne(entity, key as never, { disableIdentityMap: true }));
    },
    async upsert({ where, create, update }) {
      assertKey(em, schema, where);
      if (mongo) {
        const collection = (em as never as { getCollection(e: unknown): any }).getCollection(entity);
        // Defaults of the entity are written on insert only, and never a field that `update` sets.
        const defaults = Object.fromEntries(Object.entries({ active: true, ...where, ...create }).filter(([name]) => !(name in update)));
        await collection.findOneAndUpdate(where, { $set: update, $setOnInsert: defaults }, { upsert: true, session: (em as any).getTransactionContext?.() });
      } else {
        await (em as any).createQueryBuilder(entity).insert({ ...where, ...create }).onConflict(Object.keys(where)).merge(update).execute();
      }
      return (await repo.findOne({ where })) as Row;
    },
    async delete({ where }) {
      assertKey(em, schema, where);
      const row = await em.findOne(entity, where as never, { disableIdentityMap: true });
      if (row === null) return null;
      await em.nativeDelete(entity, where as never);
      return plain(row);
    },
  };
  return repo;
};

/**
 * @param em - The session (a fork, or a transaction's entity manager).
 * @param entities - Name to entity schema.
 * @param extend - Per-name extensions; `repo` is always the built-in repository.
 * @returns The typed-by-hand database object a function would receive as `context.database`.
 */
export const makeDb = (em: EntityManager, entities: Record<string, EntitySchema>, extend: Record<string, Extend> = {}): Db => {
  const mongo = em.getPlatform().constructor.name.startsWith("Mongo");
  const db = { em } as Db;
  for (const [name, schema] of Object.entries(entities)) {
    const repo = builtIn(em, schema, mongo);
    db[name] = { ...repo, ...(extend[name]?.(repo) ?? {}) } as Repo;
  }
  db.transaction = (fn) => em.transactional((tx) => fn(makeDb(tx, entities, extend)));
  return db;
};
