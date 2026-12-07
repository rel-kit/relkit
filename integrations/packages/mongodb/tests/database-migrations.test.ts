/**
 * Migrations of a `relkit/database` service on MongoDB: `create` writes a blank migration that
 * imports `Migration` from `@relkit/mongodb/migrations` and says it is filled by hand; `up` creates
 * the entities' indexes, unique keys included, then runs it; `status` reports it applied; and two
 * `up` runs started together apply each migration once under the lock document.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { acquireMongo, mongoAvailable } from "./mongo-harness.js";

const Article = defineEntity("Article", (t) => ({
  id: t.id("objectId"),
  slug: t.string().unique(),
  title: t.string(),
}));
const service = defineDatabase({ entities: { articles: Article } });

describe.skipIf(!mongoAvailable)("migrations on MongoDB", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  /** A fresh database and a migration folder inside the package, so its own name resolves. */
  const setup = async () => {
    const database = (await acquireMongo())!;
    cleanups.push(database.close);
    const base = join(import.meta.dir, "../.relkit");
    await mkdir(base, { recursive: true });
    const folder = await mkdtemp(join(base, "migrations-"));
    cleanups.push(() => rm(folder, { recursive: true, force: true }));
    const open = () =>
      openMigrations(service, {
        connection: { entry: "default", adapterId: "mongo", url: database.url },
        mongoDriver: () => import("../src/database/index.js"),
        folder,
      });
    return { database, folder, open };
  };

  test("a blank migration, the entities' indexes and its status", async () => {
    const { database, folder, open } = await setup();
    const migrations = await open();
    try {
      const created = await migrations.create({ name: "articles" });
      expect(created.statements).toBe(0);
      const file = join(folder, created.file!);
      const source = await readFile(file, "utf8");
      expect(source).toContain('import { Migration } from "@relkit/mongodb/migrations";');
      expect(source).toContain("write this migration's changes by hand");
      // The developer fills it in: a data change the migration owns.
      await writeFile(
        file,
        source.replace(
          "// MongoDB has no schema diff: write this migration's changes by hand.",
          'await this.getCollection("articles").insertOne({ slug: "hello", title: "Hello" });',
        ),
      );
      expect((await migrations.status()).pending).toHaveLength(1);
      expect(await migrations.up()).toHaveLength(1);
      expect(await migrations.status()).toMatchObject({ pending: [], unknown: [] });
      expect(await migrations.drift()).toBe(false);
      const indexes = await database.db.collection("articles").indexes();
      expect(indexes.some((index) => index.unique === true && "slug" in index.key)).toBe(true);
      expect(await database.db.collection("articles").countDocuments()).toBe(1);
    } finally {
      await migrations.close();
    }
  }, 60_000);

  test("two up runs started together apply each migration once", async () => {
    const { database, open } = await setup();
    const author = await open();
    await author.create({ name: "articles" });
    await author.close();
    const [first, second] = await Promise.all([open(), open()]);
    try {
      const applied = await Promise.all([first.up(), second.up()]);
      expect(applied.map((names) => names.length).sort()).toEqual([0, 1]);
      expect(await database.db.collection("mikro_orm_migrations").countDocuments()).toBe(1);
      expect(await database.db.collection("relkit_locks").countDocuments()).toBe(0);
    } finally {
      await Promise.all([first.close(), second.close()]);
    }
  }, 60_000);
});
