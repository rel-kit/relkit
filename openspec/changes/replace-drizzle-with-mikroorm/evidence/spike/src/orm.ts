/** Opens MikroORM for one spike database kind; only `@mikro-orm/sql` is used for SQLite. */
import { MikroORM as CoreORM, type Options } from "@mikro-orm/core";
import { SqliteDriver, NodeSqliteDialect } from "@mikro-orm/sql";
import { Membership, MongoMembership, MongoUser, User } from "./entities.ts";

export type Kind = "sqlite" | "postgres" | "mysql" | "pglite" | "mongo" | "mongo-standalone";
export const isBun = typeof (globalThis as { Bun?: unknown }).Bun !== "undefined";

export const urls = {
  postgres: "postgresql://postgres:spike@127.0.0.1:55432/spike",
  mysql: "mysql://root:spike@127.0.0.1:53306/spike",
  mongo: "mongodb://127.0.0.1:57017/spike?directConnection=true",
  "mongo-standalone": "mongodb://127.0.0.1:57018/spike",
};

export const sqliteDialect = async (path: string) =>
  isBun ? new (await import("./bun-sqlite-dialect.ts")).BunSqliteDialect(path) : new NodeSqliteDialect(path);

/**
 * @param kind - Database kind.
 * @param extra - Extra MikroORM options (entities, logger, dbName).
 * @returns An initialised ORM whose schema has been created fresh.
 */
export const openOrm = async (kind: Kind, extra: Partial<Options> = {}) => {
  const mongo = kind === "mongo" || kind === "mongo-standalone";
  const entities = mongo ? [MongoUser, MongoMembership] : [User, Membership];
  const base = { entities, allowGlobalContext: true, ...extra } as Options;
  let orm: CoreORM;
  if (kind === "sqlite") {
    const path = (extra.dbName as string | undefined) ?? ":memory:";
    orm = await CoreORM.init({ ...base, driver: SqliteDriver, dbName: path, driverOptions: await sqliteDialect(path) } as Options);
  } else if (kind === "postgres") {
    const { PostgreSqlDriver } = await import("@mikro-orm/postgresql");
    orm = await CoreORM.init({ ...base, driver: PostgreSqlDriver, clientUrl: urls.postgres } as Options);
  } else if (kind === "mysql") {
    const { MySqlDriver } = await import("@mikro-orm/mysql");
    orm = await CoreORM.init({ ...base, driver: MySqlDriver, clientUrl: urls.mysql } as Options);
  } else if (kind === "pglite") {
    const { PgliteDriver } = await import("@mikro-orm/pglite");
    const { PGlite } = await import("@electric-sql/pglite");
    const { vector } = await import("@electric-sql/pglite-pgvector");
    const pglite = await PGlite.create({ extensions: { vector } });
    await pglite.exec("create extension if not exists vector");
    orm = await CoreORM.init({ ...base, driver: PgliteDriver, dbName: "spike", driverOptions: { pglite } } as Options);
  } else {
    const { MongoDriver } = await import("@mikro-orm/mongodb");
    orm = await CoreORM.init({ ...base, driver: MongoDriver, clientUrl: urls[kind] } as Options);
  }
  if (extra.dbName === undefined || kind !== "sqlite") await orm.schema.refresh();
  return orm;
};
