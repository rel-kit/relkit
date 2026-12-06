/**
 * The migrations of a database service on a `mongo()` entry, on MikroORM's MongoDB migrator. MongoDB
 * has no schema to diff: `create` writes a blank migration that imports `Migration` from
 * `@relkit/mongodb/migrations`, with a `createSearchIndex` call for each vector index no migration in
 * the folder names yet. `up` first creates the entities' indexes, unique keys included, which no
 * migration writes, then runs the pending migrations, each outside a transaction. Two runs started
 * together take turns on a lock document, so each migration runs once; a crashed run's lock expires.
 */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { MikroORM } from "@mikro-orm/core";
import { Migrator } from "@mikro-orm/migrations-mongodb";
import {
  mongoSearchIndexes,
  type DatabaseActivation,
  type MongoSearchIndex,
} from "relkit/database/server";
import type { Migrations, MigrationStatus } from "relkit/database/migrations";
import { withMongoLock } from "./migration-lock.js";
import { RelkitMongoGenerator } from "./migration-generator.js";

/** What `migrations` needs from a service: its activation and the folder or the build's list. */
interface MongoMigrationsOptions {
  readonly folder?: string;
  readonly list?: readonly object[];
}

/**
 * The search indexes no migration file of the folder names yet.
 * @param folder - The migration folder.
 * @param indexes - The service's search indexes.
 * @returns The new ones.
 */
async function newSearchIndexes(
  folder: string,
  indexes: readonly MongoSearchIndex[],
): Promise<readonly MongoSearchIndex[]> {
  const files = await readdir(folder).catch(() => [] as string[]);
  const sources = await Promise.all(
    files
      .filter((file) => /\.[jt]s$/u.test(file))
      .map((file) => readFile(join(folder, file), "utf8")),
  );
  return indexes.filter((index) => !sources.some((source) => source.includes(`"${index.name}"`)));
}

/**
 * Opens the migrations of a MongoDB service.
 * @param active - The open service.
 * @param options - The folder, or the build's list.
 * @returns The migrations; `close` closes the service.
 */
export async function migrations(
  active: DatabaseActivation<object>,
  options: MongoMigrationsOptions,
): Promise<Migrations> {
  const orm = active.orm as MikroORM;
  const folder = options.folder;
  orm.config.set("migrations", {
    ...orm.config.get("migrations"),
    ...(folder === undefined ? {} : { path: folder, pathTs: folder }),
    ...(options.list === undefined ? {} : { migrationsList: [...options.list] as never }),
    emit: "ts",
    generator: RelkitMongoGenerator as never,
    transactional: false,
    silent: true,
  });
  Migrator.register(orm);
  const migrator = orm.migrator as unknown as Migrator;
  const discovery = migrator as unknown as {
    discoverMigrations(): Promise<readonly { readonly name: string }[]>;
  };
  const strip = (name: string) => name.replace(/\.[jt]s$/u, "");
  const status = async (): Promise<MigrationStatus> => {
    await migrator.getPending();
    const names = (await discovery.discoverMigrations()).map((item) => strip(item.name));
    const executed = (await migrator.getExecuted()).map((row) => strip(row.name));
    const applied = new Set(executed);
    return {
      executed,
      pending: names.filter((name) => !applied.has(name)),
      unknown: executed.filter((name) => !names.includes(name)),
    };
  };
  const searchIndexes = () => mongoSearchIndexes(active.entities);
  return Object.freeze({
    create: async (create: { name?: string; initial?: boolean } = {}) => {
      if (folder === undefined)
        throw new TypeError("Creating a migration needs the service's folder");
      RelkitMongoGenerator.pending = await newSearchIndexes(folder, searchIndexes());
      const result = await migrator.create(folder, true, false, create.name);
      return { file: result.fileName, statements: RelkitMongoGenerator.pending.length };
    },
    up: (up: { to?: string } = {}) =>
      withMongoLock(orm, async () => {
        await orm.schema.ensureIndexes();
        const ran = await migrator.up(up.to === undefined ? {} : { to: up.to });
        return ran.map((item) => strip(item.name));
      }),
    down: (down: { to?: string } = {}) =>
      withMongoLock(orm, async () => {
        const ran = await migrator.down(down.to === undefined ? {} : { to: down.to });
        return ran.map((item) => strip(item.name));
      }),
    status,
    // MongoDB has no schema to drift; a vector index that no migration creates yet is drift.
    drift: async () =>
      folder !== undefined && (await newSearchIndexes(folder, searchIndexes())).length > 0,
    close: () => active.close(),
  });
}
