/** 0.4: rows, no rows, commit, rollback and savepoint on one dialect, plus the runtime that ran them. */
import assert from "node:assert/strict";
import { openOrm, isBun, type Kind } from "./orm.ts";
import { User } from "./entities.ts";

const kind = (process.argv[2] ?? "sqlite") as Kind;
const orm = await openOrm(kind);
const em = orm.em.fork();
const checks: Record<string, string> = {};
const rows = await em.execute("select 1 as x");
assert.equal(Number((rows as any[])[0].x), 1); checks.rows = "pass";
const none = await em.execute("update users set active = ? where id = ?", [true, -1], "run");
assert.equal((none as any).affectedRows, 0); checks.noRows = "pass";
const returning = await em.execute("insert into users (email, active) values (?, ?) returning id", ["r@example.com", true]);
assert.equal((returning as any[]).length, 1); checks.insertReturning = "pass";
await em.transactional(async (tx) => { tx.create(User, { email: "commit@example.com" } as never); });
assert.equal(await orm.em.fork().count(User, { email: "commit@example.com" } as never), 1); checks.commit = "pass";
await assert.rejects(em.transactional(async (tx) => { await tx.insert(User, { email: "rb@example.com" } as never); throw new Error("x"); }));
assert.equal(await orm.em.fork().count(User, { email: "rb@example.com" } as never), 0); checks.rollback = "pass";
await em.transactional(async (tx) => {
  await tx.insert(User, { email: "outer@example.com" } as never);
  await assert.rejects(tx.transactional(async (inner) => { await inner.insert(User, { email: "inner@example.com" } as never); throw new Error("inner"); }));
  await tx.insert(User, { email: "after@example.com" } as never);
});
assert.deepEqual((await orm.em.fork().find(User, { email: { $in: ["outer@example.com", "inner@example.com", "after@example.com"] } } as never, { orderBy: { id: "asc" } as never })).map((u: any) => u.email), ["outer@example.com", "after@example.com"]);
checks.savepoint = "pass";
await orm.close(true);
console.log(JSON.stringify({ kind, runtime: isBun ? `bun ${(globalThis as any).Bun.version}` : `node ${process.version}`, checks }));
