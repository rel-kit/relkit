/**
 * MongoDB conformance of `relkit/database` for one runtime: CI runs it with `bun` on the Bun leg and
 * with `node --experimental-strip-types` on each Node leg, against a single-node replica set
 * (`RELKIT_TEST_MONGO_URL`). It imports the built packages, so the runtime loads the driver the
 * package ships with. It runs the repository methods, a commit and a rollback, decision 21's abort
 * (a caught duplicate key fails the invocation with `RELKIT_DB_TRANSACTION_ABORTED`, a failed nested
 * call fails its caller), the migrations, the refusal of a standalone server when
 * `RELKIT_TEST_MONGO_STANDALONE_URL` is set, and vector search when `RELKIT_TEST_MONGO_SEARCH_URL`
 * names a server with `mongot`.
 */
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { activateDatabaseService, runDatabaseInvocation } from "relkit/database/server";
import { acquireMongo } from "../mongo-harness.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const Account = defineEntity("Account", (t) => ({
  id: t.id("objectId"),
  email: t.string().unique(),
  plan: t.string().default("free"),
}));
const Note = defineEntity(
  "Note",
  (t) => ({ id: t.id("objectId"), team: t.string(), embedding: t.vector(3).nullable() }),
  { indexes: [{ on: "embedding", type: "vector", distance: "cosine", filterBy: ["team"] }] },
);
const accounts = defineDatabase({ entities: { accounts: Account } });
const notes = defineDatabase({ entities: { notes: Note } });
const mongoDriver = () => import("@relkit/mongodb/database");

await repositories();
if (process.env.RELKIT_TEST_MONGO_STANDALONE_URL !== undefined) await standalone();
if (process.env.RELKIT_TEST_MONGO_SEARCH_URL !== undefined) await vectors();
console.log(`MongoDB conformance passed on ${runtime}`);

/** The repository methods, the invocation's commit, rollback and abort, and the migrations. */
async function repositories(): Promise<void> {
  const database = await acquireMongo();
  assert.ok(database, "Set RELKIT_TEST_MONGO_URL to a replica set");
  const connection = { entry: "default", adapterId: "mongo", url: database.url };
  const migrations = await openMigrations(accounts, { connection, mongoDriver, list: [] });
  await migrations.up();
  await migrations.close();
  const active = await activateDatabaseService(accounts, { connection, mongoDriver });
  try {
    const db = active.context;
    type Db = typeof db;
    const services = new Map([["main", active]]) as never;
    const ada = await db.accounts.insert({ data: { email: "ada@x" } });
    assert.match(ada.id, /^[0-9a-f]{24}$/u);
    await db.accounts.insertMany({ data: [{ email: "bob@x" }, { email: "cy@x" }] });
    assert.equal(
      (await db.accounts.update({ where: { id: ada.id }, data: { plan: "pro" } }))?.plan,
      "pro",
    );
    assert.equal(
      (await db.accounts.upsert({ where: { email: "dee@x" }, create: {}, update: { plan: "x" } }))
        .plan,
      "free",
    );
    await db.accounts.delete({ where: { email: "cy@x" } });
    assert.equal(await db.accounts.count({ where: { plan: "free" } }), 2);
    await runDatabaseInvocation(services, {}, async (invocation) => {
      await (invocation.database("main") as Db).accounts.insert({ data: { email: "kept@x" } });
    });
    await assert.rejects(
      runDatabaseInvocation(services, {}, async (invocation) => {
        await (invocation.database("main") as Db).accounts.insert({ data: { email: "gone@x" } });
        throw new Error("handler failed");
      }),
      /handler failed/u,
    );
    await assert.rejects(
      runDatabaseInvocation(services, {}, async (invocation) => {
        const tx = invocation.database("main") as Db;
        await tx.accounts.insert({ data: { email: "first@x" } });
        await tx.accounts.insert({ data: { email: "ada@x" } }).catch(() => undefined);
        return "caught";
      }),
      (error: { code?: string }) => error.code === "RELKIT_DB_TRANSACTION_ABORTED",
    );
    await assert.rejects(
      runDatabaseInvocation(services, {}, async (outer) => {
        await (outer.database("main") as Db).accounts.insert({ data: { email: "outer@x" } });
        await runDatabaseInvocation(services, { parent: outer }, async (inner) => {
          await (inner.database("main") as Db).accounts.insert({ data: { email: "inner@x" } });
          throw new Error("nested failed");
        }).catch(() => undefined);
      }),
      (error: { code?: string }) => error.code === "RELKIT_DB_TRANSACTION_ABORTED",
    );
    const emails = (await db.accounts.findMany({ orderBy: { email: "asc" } })).map(
      (row) => row.email,
    );
    assert.deepEqual(emails, ["ada@x", "bob@x", "dee@x", "kept@x"]);
  } finally {
    await active.close();
    await database.close();
  }
}

/** A standalone server is refused at start. */
async function standalone(): Promise<void> {
  const database = await acquireMongo(process.env.RELKIT_TEST_MONGO_STANDALONE_URL);
  assert.ok(database);
  try {
    await assert.rejects(
      activateDatabaseService(accounts, {
        connection: { entry: "default", adapterId: "mongo", url: database.url },
        mongoDriver,
      }),
      (error: { code?: string }) => error.code === "RELKIT_DB_TRANSACTIONS_REQUIRED",
    );
  } finally {
    await database.close();
  }
}

/** The search index from a generated migration, and `findNearest` with `score`. */
async function vectors(): Promise<void> {
  const database = await acquireMongo(process.env.RELKIT_TEST_MONGO_SEARCH_URL);
  assert.ok(database);
  const base = join(import.meta.dirname, "../../.relkit");
  await mkdir(base, { recursive: true });
  const folder = await mkdtemp(join(base, "vector-"));
  const connection = { entry: "default", adapterId: "mongo", url: database.url };
  try {
    const migrations = await openMigrations(notes, { connection, mongoDriver, folder });
    assert.equal((await migrations.create({ name: "notes" })).statements, 1);
    assert.equal((await migrations.up()).length, 1);
    await migrations.close();
    const active = await activateDatabaseService(notes, { connection, mongoDriver });
    try {
      const db = active.context;
      await db.notes.insertMany({
        data: [
          { team: "a", embedding: [1, 0, 0] },
          { team: "a", embedding: [0, 1, 0] },
          { team: "b", embedding: [1, 0.1, 0] },
        ],
      });
      let rows: Awaited<ReturnType<typeof db.notes.findNearest>> = [];
      for (let attempt = 0; attempt < 60 && rows.length < 2; attempt += 1) {
        rows = await db.notes.findNearest({
          field: "embedding",
          to: [1, 0, 0],
          where: { team: "a" },
          limit: 5,
        });
        if (rows.length < 2) await new Promise((resolve) => setTimeout(resolve, 500));
      }
      assert.deepEqual(
        rows.map((row) => row.embedding),
        [
          [1, 0, 0],
          [0, 1, 0],
        ],
      );
      assert.ok(rows[0]!.score > rows[1]!.score, "score: higher is closer");
    } finally {
      await active.close();
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
    await database.close();
  }
}
