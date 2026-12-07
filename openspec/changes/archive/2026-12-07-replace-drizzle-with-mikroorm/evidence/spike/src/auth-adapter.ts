/** 0.2: a RelKit-owned Better Auth adapter on `createAdapterFactory`, over MikroORM, with a schema check. */
import { createAdapterFactory } from "better-auth/adapters";
import { createSchemaCheck, diffSchema, getExpectedSchema, registerSchemaCheck } from "@better-auth/core/db/internal";
import { DatabaseSchema } from "@mikro-orm/sql";
import type { EntitySchema, MikroORM } from "@mikro-orm/core";

type CleanedWhere = { field: string; value: unknown; operator: string; connector: "AND" | "OR" };
const op = ({ field, value, operator }: CleanedWhere) => {
  switch (operator) {
    case "eq": return { [field]: value };
    case "ne": return { [field]: { $ne: value } };
    case "lt": case "lte": case "gt": case "gte": return { [field]: { [`$${operator}`]: value } };
    case "in": return { [field]: { $in: value } };
    case "not_in": return { [field]: { $nin: value } };
    case "contains": return { [field]: { $like: `%${value}%` } };
    case "starts_with": return { [field]: { $like: `${value}%` } };
    case "ends_with": return { [field]: { $like: `%${value}` } };
    default: throw new Error(`unsupported operator ${operator}`);
  }
};
const filter = (where: CleanedWhere[] = []) => {
  if (where.length === 0) return {};
  const and = where.filter((w) => w.connector !== "OR").map(op);
  const or = where.filter((w) => w.connector === "OR").map(op);
  return or.length === 0 ? { $and: and } : { $and: [...and, { $or: or }] };
};

/**
 * @param orm - The open ORM.
 * @param entities - Model name to entity.
 * @param statements - Optional sink for the auth statement count.
 * @returns A Better Auth database adapter factory.
 */
export const mikroOrmAdapter = (orm: MikroORM, entities: Record<string, EntitySchema>, numericIds = false) => {
  const factory = createAdapterFactory({
    config: {
      adapterId: "relkit-mikroorm",
      adapterName: "RelKit MikroORM",
      supportsJSON: true,
      supportsDates: true,
      supportsBooleans: true,
      supportsNumericIds: numericIds,
      supportsArrays: true,
    },
    adapter: ({ options }) => {
      const em = () => orm.em.fork();
      const entity = (model: string) => entities[model] as never;
      const plain = (row: any) => (row === null ? null : { ...row });
      const adapter = {
        async create({ model, data }: any) {
          const fork = em();
          const row = fork.create(entity(model), data);
          await fork.persist(row).flush();
          return plain((await fork.findOne(entity(model), { id: (row as any).id }, { disableIdentityMap: true })) as any);
        },
        async findOne({ model, where }: any) {
          return plain(await em().findOne(entity(model), filter(where) as never, { disableIdentityMap: true }));
        },
        async findMany({ model, where, limit, sortBy, offset }: any) {
          const rows = await em().find(entity(model), filter(where) as never, { limit, offset, orderBy: sortBy ? ({ [sortBy.field]: sortBy.direction } as never) : undefined, disableIdentityMap: true });
          return rows.map(plain);
        },
        async count({ model, where }: any) {
          return em().count(entity(model), filter(where) as never);
        },
        async update({ model, where, update }: any) {
          const fork = em();
          const row = await fork.findOne(entity(model), filter(where) as never);
          if (row === null) return null;
          fork.assign(row, update);
          await fork.flush();
          return plain(await em().findOne(entity(model), { id: (row as any).id } as never, { disableIdentityMap: true }));
        },
        async updateMany({ model, where, update }: any) {
          return em().nativeUpdate(entity(model), filter(where) as never, update);
        },
        async delete({ model, where }: any) {
          await em().nativeDelete(entity(model), filter(where) as never);
        },
        async deleteMany({ model, where }: any) {
          return em().nativeDelete(entity(model), filter(where) as never);
        },
      };
      return adapter as never;
    },
  });
  return (options: any) => {
    const adapter = factory(options);
    // The schema check Better Auth runs for adapters that register one (RELKIT_AUTH_SCHEMA_MISMATCH).
    registerSchemaCheck(adapter, createSchemaCheck(async () => {
      const connection = orm.em.getConnection() as never;
      const schema = await DatabaseSchema.create(connection, orm.em.getPlatform() as never, orm.config as never);
      const actual = schema.getTables().map((table) => ({
        name: table.name,
        columns: table.getColumns().map((column) => ({ name: column.name, nullable: column.nullable === true, hasDefault: column.default != null })),
      }));
      return diffSchema(getExpectedSchema(options), actual);
    }, "database"));
    return adapter;
  };
};
