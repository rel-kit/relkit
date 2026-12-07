/** 0.8: the ported tests on an embedded Postgres (PGlite) through MikroORM, start time, and one vector column. */
import assert from "node:assert/strict";
import { defineEntity, p, MikroORM, type Options } from "@mikro-orm/core";
import { openOrm, isBun } from "./orm.ts";
import { runDataModelTests } from "./data-model.ts";

const out: Record<string, unknown> = { runtime: isBun ? `bun ${(globalThis as any).Bun.version}` : `node ${process.version}` };
let started = performance.now();
const orm = await openOrm("pglite");
out.startMs = Math.round(performance.now() - started); // PGlite.create + vector extension + MikroORM.init + schema
await orm.close(true);

started = performance.now();
out.dataModel = await runDataModelTests("pglite");
out.dataModelMs = Math.round(performance.now() - started); // three fresh databases, as the suite opens them

const Document = defineEntity({
  name: "Document",
  tableName: "documents",
  properties: {
    id: p.integer().primary().autoincrement(),
    title: p.string(),
    embedding: p.string().columnType("vector(3)").nullable(),
  },
});
const vectors = await openOrm("pglite", { entities: [Document] } as Partial<Options>);
const em = vectors.em.fork();
const ddl = (await vectors.schema.getCreateSchemaSQL()).split("\n").find((line) => line.includes("documents"));
for (const [title, embedding] of [["near", "[1,0,0]"], ["far", "[0,0,1]"], ["none", null]] as const) em.create(Document, { title, embedding } as never);
await em.flush();
await em.getConnection().execute("create index on documents using hnsw (embedding vector_l2_ops)");
const nearest = await em.getConnection().execute("select title from documents order by embedding <-> ? limit 3", ["[0.9,0.1,0]"]);
assert.deepEqual(nearest.map((row: any) => row.title), ["near", "far", "none"]);
out.vector = { ddl, hnswIndex: "created", nearestFirst: nearest.map((row: any) => row.title) };
await vectors.close(true);
console.log(JSON.stringify(out, null, 1));
