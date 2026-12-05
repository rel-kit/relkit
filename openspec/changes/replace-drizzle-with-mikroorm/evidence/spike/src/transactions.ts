/**
 * 0.5: one transaction per invocation and a savepoint per write. Prints JSON: two SQLite writers,
 * nested calls, a caught unique-key error, the cost of a savepoint per write, and readers beside 100 writes.
 * `node|bun src/transactions.ts <sqlite|postgres>`; the readers run only on Postgres.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EntityManager } from "@mikro-orm/core";
import { openOrm, isBun, type Kind } from "./orm.ts";
import { User } from "./entities.ts";

const kind = (process.argv[2] ?? "sqlite") as Kind;
const out: Record<string, unknown> = { kind, runtime: isBun ? `bun ${(globalThis as any).Bun.version}` : `node ${process.version}` };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pct = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor((values.length * p) / 100))]!;
/** A repository write as task 2.5 runs it: inside the invocation's transaction, in its own savepoint. */
const write = (tx: EntityManager, email: string, savepoint: boolean) =>
  savepoint ? tx.transactional((sp) => sp.insert(User, { email } as never)) : tx.insert(User, { email } as never);

const file = kind === "sqlite" ? join(mkdtempSync(join(tmpdir(), "spike-")), "db.sqlite") : undefined;
const orm = await openOrm(kind, file ? ({ dbName: file } as never) : {});
if (file) await orm.schema.create();

// Two concurrent invocations, one transaction each, the first holding its transaction open for 200 ms.
{
  const order: string[] = [];
  const invocation = (name: string, hold: number) => orm.em.fork().transactional(async (tx) => {
    order.push(`${name} begin`);
    await tx.insert(User, { email: `${name}@example.com` } as never);
    await sleep(hold);
    order.push(`${name} commit`);
  });
  const started = performance.now();
  const results = await Promise.allSettled([invocation("first", 200), sleep(20).then(() => invocation("second", 0))]);
  out.twoWritersSameOrm = { order, outcomes: results.map((r) => r.status === "fulfilled" ? "ok" : String((r as PromiseRejectedResult).reason?.message).slice(0, 120)), ms: Math.round(performance.now() - started) };
}
if (file) {
  // Two server instances on one file: separate ORMs, separate connections.
  const other = await openOrm("sqlite", { dbName: file } as never);
  const results = await Promise.allSettled([
    orm.em.fork().transactional(async (tx) => { await tx.insert(User, { email: "a1@example.com" } as never); await sleep(200); }),
    sleep(20).then(() => other.em.fork().transactional(async (tx) => { await tx.insert(User, { email: "b1@example.com" } as never); })),
  ]);
  out.twoWritersTwoConnections = results.map((r) => r.status === "fulfilled" ? "ok" : String((r as PromiseRejectedResult).reason?.message).slice(0, 160));
  await other.close(true);
}

// Nested calls on one invocation's transaction.
await orm.em.fork().transactional(async (tx) => {
  await write(tx, "caller@example.com", true);
  const failing = await tx.transactional(async (nested) => { await write(nested, "nested-fail@example.com", true); throw new Error("nested"); }).then(() => "ok", (e) => `rejected: ${e.message}`);
  const together = await Promise.allSettled([
    tx.transactional((nested) => write(nested, "together-1@example.com", true)),
    tx.transactional((nested) => write(nested, "together-2@example.com", true)),
  ]);
  let caught = "no error";
  try { await write(tx, "caller@example.com", true); } catch (e) { caught = `caught: ${(e as Error).constructor.name}`; }
  await write(tx, "after-caught@example.com", true);
  out.nested = { failing, together: together.map((r) => r.status === "fulfilled" ? "ok" : String((r as PromiseRejectedResult).reason?.message).slice(0, 160)), caughtUniqueError: caught };
}).then(() => (out.nestedCommit = "committed"), (e) => (out.nestedCommit = `failed: ${String(e.message).slice(0, 160)}`));
out.nestedRows = (await orm.em.fork().find(User, { email: { $in: ["caller@example.com", "nested-fail@example.com", "together-1@example.com", "together-2@example.com", "after-caught@example.com"] } } as never)).map((u: any) => u.email).sort();

// The cost of a savepoint per write: 500 inserts in one transaction, with and without.
const timeWrites = async (savepoint: boolean, n: number, prefix: string) => {
  const started = performance.now();
  await orm.em.fork().transactional(async (tx) => { for (let i = 0; i < n; i += 1) await write(tx, `${prefix}-${i}@example.com`, savepoint); });
  return (performance.now() - started) / n;
};
await timeWrites(true, 50, "warm-a"); await timeWrites(false, 50, "warm-b");
const plain = await timeWrites(false, 500, "plain");
const withSavepoint = await timeWrites(true, 500, "savepoint");
out.savepointCost = { plainMsPerWrite: +plain.toFixed(4), savepointMsPerWrite: +withSavepoint.toFixed(4), addedMsPerWrite: +(withSavepoint - plain).toFixed(4) };

if (kind === "postgres") {
  // 100 writes in one invocation beside 8 readers on their own connections, with and without savepoints.
  const readersBeside = async (savepoint: boolean, label: string) => {
    let running = true; const samples: number[] = [];
    const reader = async () => { const em = orm.em.fork(); while (running) { const t = performance.now(); await em.getConnection().execute("select id, email from users where id = ?", [1 + Math.floor(Math.random() * 500)]); samples.push(performance.now() - t); } };
    const readers = Array.from({ length: 8 }, reader);
    await sleep(100);
    const started = performance.now();
    await orm.em.fork().transactional(async (tx) => { for (let i = 0; i < 100; i += 1) await write(tx, `${label}-${i}@example.com`, savepoint); });
    const writerMs = performance.now() - started;
    running = false; await Promise.all(readers);
    return { writerMs: Math.round(writerMs), readerSamples: samples.length, readerP50Ms: +pct(samples, 50).toFixed(3), readerP95Ms: +pct(samples, 95).toFixed(3) };
  };
  await readersBeside(false, "warm-r");
  const without = await readersBeside(false, "r-plain");
  const withSp = await readersBeside(true, "r-savepoint");
  out.hundredWrites = { without, withSavepoints: withSp, readerP95Ratio: +(withSp.readerP95Ms / without.readerP95Ms).toFixed(3), bar: 1.2 };
}
await orm.close(true);
console.log(JSON.stringify(out, null, 1));
