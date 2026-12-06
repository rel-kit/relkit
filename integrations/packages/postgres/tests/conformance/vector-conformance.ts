/**
 * Vector search conformance of `relkit/database` on Postgres with pgvector for one runtime: CI runs
 * it with `bun` on the Bun leg and with `node --experimental-strip-types` on each Node leg, against
 * the job's pgvector service (`RELKIT_TEST_POSTGRES_URL`). It imports the built packages. A
 * generated migration creates the extension, the column and the HNSW index, built concurrently in a
 * non-transactional migration under the session lock; `findNearest` returns
 * rows nearest first with `distance` and without rows that have no vector, a filtered search that
 * few rows match returns a full page, and no pooled connection keeps the scan setting.
 */
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { defineDatabase, defineEntity, sql } from "relkit/database";
import { openMigrations } from "relkit/database/migrations";
import { activateDatabaseService } from "relkit/database/server";
import { acquirePostgres } from "../postgres-harness.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const Document = defineEntity(
  "Document",
  (t) => ({ id: t.id(), organizationId: t.string(), embedding: t.vector(3).nullable() }),
  {
    indexes: [
      { on: "embedding", type: "vector", distance: "cosine", filterBy: ["organizationId"] },
    ],
  },
);
const service = defineDatabase({ entities: { documents: Document } });
const postgresDriver = () => import("@relkit/postgres/database");

const database = await acquirePostgres();
assert.ok(database, "Set RELKIT_TEST_POSTGRES_URL or RELKIT_TEST_DOCKER=1");
const base = join(import.meta.dirname, "../../.relkit");
await mkdir(base, { recursive: true });
const folder = await mkdtemp(join(base, "vector-"));
const connection = { entry: "default", adapterId: "postgres", url: database.url };
try {
  const migrations = await openMigrations(service, { connection, postgresDriver, folder });
  const created = await migrations.create({ name: "documents" });
  const source = await readFile(join(folder, created.file!), "utf8");
  assert.match(source, /create index concurrently "documents_embedding_idx"/u);
  assert.match(source, /isTransactional\(\): boolean \{\n\s+return false;/u);
  assert.equal((await migrations.up()).length, 1);
  const [index] = await database.query(
    "select indexdef from pg_indexes where tablename = 'documents' and indexdef like '%hnsw%'",
  );
  assert.match(String(index?.indexdef), /vector_cosine_ops/u);
  await migrations.close();
  const active = await activateDatabaseService(service, { connection, postgresDriver });
  try {
    const db = active.context;
    await db.documents.insertMany({
      data: [
        { organizationId: "acme", embedding: [1, 0, 0] },
        { organizationId: "acme", embedding: [0, 1, 0] },
        { organizationId: "acme", embedding: null },
      ],
    });
    const nearest = await db.documents.findNearest({
      field: "embedding",
      to: [1, 0.1, 0],
      limit: 5,
    });
    assert.deepEqual(
      nearest.map((row) => row.embedding),
      [
        [1, 0, 0],
        [0, 1, 0],
      ],
    );
    assert.ok(nearest[0]!.distance < nearest[1]!.distance, "distance: lower is closer");
    const rows = Array.from({ length: 2_000 }, (_, index) => ({
      organizationId: index % 100 === 0 ? "rare" : "common",
      embedding: [Math.sin(index) + 1.5, Math.cos(index) + 1.5, (index % 17) / 17 + 0.1],
    }));
    for (let start = 0; start < rows.length; start += 500)
      await db.documents.insertMany({ data: rows.slice(start, start + 500) });
    await db.query(sql`analyze documents`);
    const rare = await db.documents.findNearest({
      field: "embedding",
      to: [1, 1, 1],
      where: { organizationId: "rare" },
      limit: 10,
    });
    assert.equal(rare.length, 10, "a filtered search returns a full page");
    assert.ok(rare.every((row) => row.organizationId === "rare"));
    const settings = await Promise.all(
      Array.from({ length: 4 }, () =>
        db.transaction(async (tx) => {
          const [row] = await tx.query(
            sql<{
              value: string | null;
            }>`select current_setting('hnsw.iterative_scan', true) as value`,
          );
          return row?.value ?? null;
        }),
      ),
    );
    assert.ok(
      settings.every((value) => value === null || value === "off"),
      String(settings),
    );
  } finally {
    await active.close();
  }
  console.log(`Vector conformance passed on ${runtime}`);
} finally {
  await rm(folder, { recursive: true, force: true });
  await database.close();
}
