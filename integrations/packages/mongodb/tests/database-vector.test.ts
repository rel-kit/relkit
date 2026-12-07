/**
 * Vector search of `relkit/database` on MongoDB with `mongot` (`mongodb-atlas-local`): the generated
 * migration creates the `vectorSearch` search index with the `filterBy` fields and waits until it is
 * queryable; `findNearest` returns documents nearest first with MongoDB's `score` (higher is
 * closer), filters on a declared field, and fails on an undeclared one before anything runs.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { activateDatabaseService } from "relkit/database/server";
import { acquireMongo } from "./mongo-harness.js";

const Note = defineEntity(
  "Note",
  (t) => ({
    id: t.id("objectId"),
    organizationId: t.string(),
    kind: t.string(),
    embedding: t.vector(3).nullable(),
  }),
  {
    indexes: [
      { on: "embedding", type: "vector", distance: "cosine", filterBy: ["organizationId"] },
    ],
  },
);
const service = defineDatabase({ entities: { notes: Note } });
const mongoDriver = () => import("../src/database/index.js");
const searchUrl = process.env.RELKIT_TEST_MONGO_SEARCH_URL;

describe.skipIf(searchUrl === undefined)("vector search on MongoDB", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  test("the migration's search index, score nearest first and declared filters", async () => {
    const database = (await acquireMongo(searchUrl))!;
    cleanups.push(database.close);
    const base = join(import.meta.dir, "../.relkit");
    await mkdir(base, { recursive: true });
    const folder = await mkdtemp(join(base, "vector-"));
    cleanups.push(() => rm(folder, { recursive: true, force: true }));
    const connection = { entry: "default", adapterId: "mongo", url: database.url };
    const migrations = await openMigrations(service, { connection, mongoDriver, folder });
    try {
      expect(await migrations.drift()).toBe(true);
      const created = await migrations.create({ name: "notes" });
      expect(created.statements).toBe(1);
      const source = await readFile(join(folder, created.file!), "utf8");
      expect(source).toContain("await this.createSearchIndex(");
      expect(source).toContain('"name": "notes_embedding_vector"');
      expect(source).toContain('"type": "filter"');
      expect(source).toContain('await this.dropSearchIndex("notes", "notes_embedding_vector");');
      expect(await migrations.up()).toHaveLength(1);
      expect(await migrations.drift()).toBe(false);
    } finally {
      await migrations.close();
    }
    const [index] = await database.db.collection("notes").listSearchIndexes().toArray();
    expect(index).toMatchObject({ name: "notes_embedding_vector", queryable: true });
    const active = await activateDatabaseService(service, { connection, mongoDriver });
    cleanups.push(active.close);
    const db = active.context;
    await db.notes.insertMany({
      data: [
        { organizationId: "acme", kind: "a", embedding: [1, 0, 0] },
        { organizationId: "acme", kind: "b", embedding: [0, 1, 0] },
        { organizationId: "other", kind: "c", embedding: [1, 0.1, 0] },
      ],
    });
    // The search index is eventually consistent: new documents appear after a moment.
    let rows: Awaited<ReturnType<typeof db.notes.findNearest>> = [];
    for (let attempt = 0; attempt < 60 && rows.length < 3; attempt += 1) {
      rows = await db.notes.findNearest({ field: "embedding", to: [1, 0, 0], limit: 5 });
      if (rows.length < 3) await new Promise((resolve) => setTimeout(resolve, 500));
    }
    expect(rows.map((row) => row.kind)).toEqual(["a", "c", "b"]);
    expect(rows[0]!.score).toBeGreaterThan(rows[1]!.score);
    expect(rows[1]!.score).toBeGreaterThan(rows[2]!.score);
    expect(rows[0]!.id).toMatch(/^[0-9a-f]{24}$/u);
    const acme = await db.notes.findNearest({
      field: "embedding",
      to: [1, 0, 0],
      where: { organizationId: "acme" },
      limit: 5,
    });
    expect(acme.map((row) => row.kind)).toEqual(["a", "b"]);
    await expect(
      db.notes.findNearest({ field: "embedding", to: [1, 0, 0], where: { kind: "a" }, limit: 5 }),
    ).rejects.toMatchObject({ code: "RELKIT_DB_VECTOR_FIELD" });
  }, 300_000);
});
