/** 0.5: two SQLite connections on one file, with `pragma busy_timeout` on each; does the second writer wait? */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openOrm, isBun } from "./orm.ts";
import { User } from "./entities.ts";

const file = join(mkdtempSync(join(tmpdir(), "spike-")), "db.sqlite");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const a = await openOrm("sqlite", { dbName: file } as never);
await a.schema.create();
const b = await openOrm("sqlite", { dbName: file } as never);
const wal = process.argv[2] === "wal";
if (wal) await a.em.getConnection().execute("pragma journal_mode = wal");
for (const orm of [a, b]) await orm.em.getConnection().execute("pragma busy_timeout = 5000");
const started = performance.now();
const results = await Promise.allSettled([
  a.em.fork().transactional(async (tx) => { await tx.insert(User, { email: "a@example.com" } as never); await sleep(200); }),
  sleep(20).then(() => b.em.fork().transactional(async (tx) => { await tx.insert(User, { email: "b@example.com" } as never); })),
]);
console.log(JSON.stringify({ runtime: isBun ? "bun" : `node ${process.version}`, busyTimeoutMs: 5000, journal: wal ? "wal" : "delete", outcomes: results.map((r) => r.status === "fulfilled" ? "ok" : String((r as PromiseRejectedResult).reason?.message)), ms: Math.round(performance.now() - started), rows: await a.em.fork().count(User) }));
await a.close(true); await b.close(true);
