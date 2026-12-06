/**
 * Vector search of `relkit/database` on Postgres with pgvector, against a live database: the
 * generated migration creates the extension, a `vector(n)` column and an HNSW index; `findNearest`
 * returns rows nearest first with `distance`, leaves out rows without a vector, returns a full page
 * when few rows match the filter, and leaves no scan setting on the connection. The HNSW index is
 * built concurrently in a non-transactional migration under the session lock, and a function that
 * calls `findNearest` serves as an agent tool through `asTool`. An indexed
 * full-precision vector over 2,000 dimensions fails when the entity is declared.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineFunction } from "relkit";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import { s } from "relkit/schema";
import { openMigrations } from "relkit/database/migrations";
import { activateDatabaseService } from "relkit/database/server";
import { createSpanId, createTraceId } from "relkit/contracts";
import { runInExecutionContext, SpanRuntime, spanSnapshot, startRootSpan } from "relkit/invocation";
import { acquirePostgres, postgresAvailable } from "./postgres-harness.js";

const Document = defineEntity(
  "Document",
  (t) => ({
    id: t.id(),
    organizationId: t.string(),
    embedding: t.vector(3).nullable(),
  }),
  { indexes: [{ on: "embedding", type: "vector", distance: "l2", filterBy: ["organizationId"] }] },
);
const service = defineDatabase({ entities: { documents: Document } });
const driver = () => import("../src/database/index.js");

test("an indexed full-precision vector over 2,000 dimensions fails with the half option named", () => {
  expect(() =>
    defineEntity("Large", (t) => ({ id: t.id(), embedding: t.vector(3072) }), {
      indexes: [{ on: "embedding", type: "vector", distance: "cosine" }],
    }),
  ).toThrow('declare t.vector(3072, { precision: "half" })');
  expect(() =>
    defineEntity(
      "Half",
      (t) => ({ id: t.id(), embedding: t.vector(3072, { precision: "half" }) }),
      {
        indexes: [{ on: "embedding", type: "vector", distance: "cosine" }],
      },
    ),
  ).not.toThrow();
});

describe.skipIf(!postgresAvailable)("vector search on Postgres", () => {
  const cleanups: (() => Promise<void>)[] = [];
  afterAll(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
  });

  /** A fresh database migrated to the entities through a generated migration. */
  const setup = async () => {
    const database = (await acquirePostgres())!;
    cleanups.push(database.close);
    const base = join(import.meta.dir, "../.relkit");
    await mkdir(base, { recursive: true });
    const folder = await mkdtemp(join(base, "vector-"));
    cleanups.push(() => rm(folder, { recursive: true, force: true }));
    const connection = { entry: "default", adapterId: "postgres", url: database.url };
    const migrations = await openMigrations(service, {
      connection,
      postgresDriver: driver,
      folder,
    });
    const created = await migrations.create({ name: "documents" });
    await migrations.up();
    await migrations.close();
    const source = await readFile(join(folder, created.file!), "utf8");
    const active = await activateDatabaseService(service, { connection, postgresDriver: driver });
    cleanups.push(active.close);
    return { database, source, db: active.context };
  };

  test("the migration creates the extension, the column and the HNSW index", async () => {
    const { source, database } = await setup();
    expect(source.indexOf("create extension if not exists vector")).toBeLessThan(
      source.indexOf('create table "documents"'),
    );
    expect(source).toContain('"embedding" vector(3) null');
    expect(source).toContain(
      'create index concurrently "documents_embedding_idx" on "documents" using hnsw ("embedding" vector_l2_ops)',
    );
    expect(source).toContain("override isTransactional(): boolean {\n    return false;");
    const [index] = await database.query(
      "select indexdef from pg_indexes where tablename = 'documents' and indexdef like '%hnsw%'",
    );
    expect(String(index?.indexdef)).toContain("vector_l2_ops");
  }, 60_000);

  test("nearest first with distance, without rows that have no vector", async () => {
    const { db } = await setup();
    await db.documents.insertMany({
      data: [
        { organizationId: "acme", embedding: [1, 0, 0] },
        { organizationId: "acme", embedding: [0, 1, 0] },
        { organizationId: "acme", embedding: null },
        { organizationId: "other", embedding: [1, 0.1, 0] },
      ],
    });
    const rows = await db.documents.findNearest({ field: "embedding", to: [1, 0, 0], limit: 5 });
    expect(rows.map((row) => row.embedding)).toEqual([
      [1, 0, 0],
      [1, 0.1, 0],
      [0, 1, 0],
    ]);
    expect(rows[0]!.distance).toBe(0);
    expect(rows.map((row) => row.distance)).toEqual(
      [...rows.map((row) => row.distance)].sort((a, b) => a - b),
    );
    const acme = await db.documents.findNearest({
      field: "embedding",
      to: [0, 1, 0],
      where: { organizationId: "acme" },
      limit: 5,
    });
    expect(acme.map((row) => row.embedding)).toEqual([
      [0, 1, 0],
      [1, 0, 0],
    ]);
    await expect(
      db.documents.findNearest({ field: "embedding", to: [1, 0], limit: 5 }),
    ).rejects.toMatchObject({ code: "RELKIT_DB_VECTOR_FIELD" });
  }, 60_000);

  test("a filtered search returns a full page and leaves no scan setting behind", async () => {
    const { db, database } = await setup();
    const rows = Array.from({ length: 5_000 }, (_, index) => ({
      organizationId: index % 100 === 0 ? "rare" : "common",
      embedding: [Math.sin(index), Math.cos(index), (index % 17) / 17],
    }));
    for (let start = 0; start < rows.length; start += 1_000)
      await db.documents.insertMany({ data: rows.slice(start, start + 1_000) });
    await database.query("analyze documents");
    const found = await db.documents.findNearest({
      field: "embedding",
      to: [0.5, 0.5, 0.5],
      where: { organizationId: "rare" },
      limit: 10,
    });
    expect(found).toHaveLength(10);
    expect(found.every((row) => row.organizationId === "rare")).toBe(true);
    const plain = await db.documents.findNearest({
      field: "embedding",
      to: [0.5, 0.5, 0.5],
      limit: 3,
    });
    expect(plain).toHaveLength(3);
    // Every pooled connection is back on the default scan; one that never loaded pgvector has none.
    const settings = await Promise.all(
      Array.from({ length: 5 }, () =>
        db.transaction(async (tx) => {
          const [row] = await tx.query(
            sql<{ value: string }>`select current_setting('hnsw.iterative_scan', true) as value`,
          );
          return row?.value;
        }),
      ),
    );
    expect(settings.every((value) => value === "off" || value === null)).toBe(true);
  }, 120_000);

  test("the span is findNearest with dimensions, limit and metric, and never the vector", async () => {
    const { db } = await setup();
    await db.documents.insert({ data: { organizationId: "acme", embedding: [0.25, 0.5, 0.75] } });
    const spans: { name: string; attributes?: Record<string, unknown> }[] = [];
    const runtime = new SpanRuntime({
      ids: { next: (kind) => (kind === "trace" ? createTraceId() : createSpanId()) },
      observer: (event) => void spans.push(spanSnapshot(event) as never),
    });
    const root = startRootSpan(runtime, "request", "server");
    await runInExecutionContext(
      { span: root, runtime, invocationId: "inv-1", functionId: "documents.search" },
      () => db.documents.findNearest({ field: "embedding", to: [0.25, 0.5, 0.75], limit: 4 }),
    );
    runtime.close();
    const span = spans.findLast((entry) => entry.name === "relkit.database.findNearest");
    expect(span?.attributes).toMatchObject({
      "db.operation.name": "findNearest",
      "relkit.database.vector.dimensions": 3,
      "relkit.database.vector.limit": 4,
      "relkit.database.vector.metric": "l2",
      "relkit.database.rows": 1,
    });
    expect(JSON.stringify(spans)).not.toContain("0.25,0.5,0.75");
  }, 60_000);

  test("a function that calls findNearest serves as an agent tool", async () => {
    const { db } = await setup();
    await db.documents.insertMany({
      data: [
        { organizationId: "acme", embedding: [1, 0, 0] },
        { organizationId: "acme", embedding: [0, 0, 1] },
        { organizationId: "other", embedding: [1, 0, 0] },
      ],
    });
    const search = defineFunction({
      id: "documents.search",
      input: s.object({ organizationId: s.string(), vector: s.array(s.number()) }),
      output: s.array(s.object({ id: s.number(), distance: s.number() })),
      handler: async ({ organizationId, vector }) =>
        (
          await db.documents.findNearest({
            field: "embedding",
            to: vector,
            where: { organizationId },
            limit: 5,
          })
        ).map((row) => ({ id: row.id, distance: row.distance })),
    });
    const tool = search.asTool({
      description: "Find an organization's documents nearest a vector",
      sideEffect: "read",
      approval: "never",
    });
    expect(tool.id).toBe("documents.search.tool");
    const found = await tool.invoke({ organizationId: "acme", vector: [1, 0, 0] });
    expect(found).toHaveLength(2);
    expect(found[0]!.distance).toBe(0);
    expect(found[0]!.distance).toBeLessThan(found[1]!.distance);
  }, 60_000);
});
