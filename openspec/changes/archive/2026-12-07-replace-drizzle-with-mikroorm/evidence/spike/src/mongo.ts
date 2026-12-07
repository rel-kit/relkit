/** 0.7: commit, rollback, a nested call and a caught duplicate on MongoDB; `mongo` (replica set) or `mongo-standalone`. */
import { openOrm, isBun, type Kind } from "./orm.ts";
import { MongoUser as User } from "./entities.ts";

const kind = (process.argv[2] ?? "mongo") as Kind;
const out: Record<string, unknown> = { kind, runtime: isBun ? `bun ${(globalThis as any).Bun.version}` : `node ${process.version}` };
const attempt = async (name: string, run: () => Promise<unknown>) => {
  try { await run(); out[name] = "ok"; } catch (e) { out[name] = `${(e as Error).constructor.name}: ${String((e as Error).message).slice(0, 160)}`; }
};
const emails = async (...list: string[]) => (await orm.em.fork().find(User, { email: { $in: list } } as never)).map((u: any) => u.email).sort();
const orm = await openOrm(kind);
await orm.schema.ensureIndexes();
await attempt("plainWrite", () => orm.em.fork().insert(User, { email: "plain@example.com" } as never));
await attempt("commit", () => orm.em.fork().transactional(async (tx) => { await tx.insert(User, { email: "commit@example.com" } as never); }));
await attempt("rollback", () => orm.em.fork().transactional(async (tx) => { await tx.insert(User, { email: "rollback@example.com" } as never); throw new Error("rollback"); }));
out.afterCommitAndRollback = await emails("commit@example.com", "rollback@example.com");
// A nested call that fails, caught by the caller: no savepoint on MongoDB.
await attempt("nestedFailureCaught", () => orm.em.fork().transactional(async (tx) => {
  await tx.insert(User, { email: "outer@example.com" } as never);
  await tx.transactional(async (inner) => { await inner.insert(User, { email: "inner@example.com" } as never); throw new Error("inner"); }).catch(() => undefined);
  await tx.insert(User, { email: "after-nested@example.com" } as never);
}));
out.afterNested = await emails("outer@example.com", "inner@example.com", "after-nested@example.com");
// The caller fails after a nested call that succeeded: is the nested write kept?
await attempt("callerFailsAfterNested", () => orm.em.fork().transactional(async (tx) => {
  await tx.insert(User, { email: "caller2@example.com" } as never);
  await tx.transactional((inner) => inner.insert(User, { email: "inner2@example.com" } as never));
  throw new Error("caller fails");
}));
out.afterCallerFails = await emails("caller2@example.com", "inner2@example.com");
// A caught duplicate-key error, then another write, in one transaction.
await attempt("caughtDuplicateThenWrite", () => orm.em.fork().transactional(async (tx) => {
  await tx.insert(User, { email: "dup-caller@example.com" } as never);
  await tx.insert(User, { email: "plain@example.com" } as never).catch(() => undefined);
  await tx.insert(User, { email: "after-dup@example.com" } as never);
}));
out.afterDuplicate = await emails("dup-caller@example.com", "after-dup@example.com");
await orm.close(true);
console.log(JSON.stringify(out, null, 1));
