/**
 * 0.5: time and statement count of `update` and `delete` through today's Drizzle service and through the
 * MikroORM stand-in, on SQLite (in memory) and Postgres, on Bun. Run with cwd `examples/data-model` of the
 * checkout so `@relkit/drizzle` resolves its patched `drizzle-orm`: `REPO=<checkout> bun <spike>/src/speed.ts <kind>`.
 */
// @ts-ignore bun only
import { Database } from "bun:sqlite";
import { openOrm, urls, type Kind } from "./orm.ts";
import { makeDb } from "./service.ts";
import { Membership, User } from "./entities.ts";

const kind = (process.argv[2] ?? "sqlite") as Kind;
const ROUNDS = Number(process.env.ROUNDS ?? 300);
const repo = process.env.REPO!;
const app = `${repo}/examples/data-model/node_modules`;
let statements = 0;
for (const method of ["prepare", "query"] as const) {
  const original = Database.prototype[method];
  Database.prototype[method] = function (this: unknown, ...args: unknown[]) { statements += 1; return original.apply(this, args as never); };
}
const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
type Ops = { update(id: number): Promise<unknown>; insert(email: string): Promise<{ id: number }>; delete(id: number): Promise<unknown> };

const pgStatements = async (run: () => Promise<unknown>) => {
  if (kind !== "postgres") { statements = 0; await run(); return statements; }
  const { default: pg } = await import("pg");
  const admin = new pg.Client(urls.postgres); await admin.connect();
  const before = Number((await admin.query("select coalesce(sum(calls),0) as n from pg_stat_statements where query not ilike '%pg_stat_statements%'")).rows[0].n);
  await run();
  const after = Number((await admin.query("select coalesce(sum(calls),0) as n from pg_stat_statements where query not ilike '%pg_stat_statements%'")).rows[0].n);
  await admin.end();
  return after - before;
};

const measure = async (label: string, ops: Ops) => {
  const seed = await ops.insert(`seed-${label}@example.com`);
  for (let i = 0; i < 20; i += 1) await ops.update(seed.id); // warm-up
  const ids: number[] = [];
  for (let i = 0; i < ROUNDS; i += 1) ids.push((await ops.insert(`${label}-${i}@example.com`)).id);
  const update: number[] = []; const del: number[] = [];
  for (let i = 0; i < ROUNDS; i += 1) { const t = performance.now(); await ops.update(seed.id); update.push(performance.now() - t); }
  for (const id of ids) { const t = performance.now(); await ops.delete(id); del.push(performance.now() - t); }
  const spare = await ops.insert(`spare-${label}@example.com`);
  const updateStatements = await pgStatements(() => ops.update(seed.id));
  const deleteStatements = await pgStatements(() => ops.delete(spare.id));
  return { label, updateMedianMs: +median(update).toFixed(4), deleteMedianMs: +median(del).toFixed(4), updateStatements, deleteStatements };
};

const drizzleOps = async (): Promise<[Ops, () => Promise<void>]> => {
  const { activateDrizzleService, defineDrizzleService } = await import(`${app}/@relkit/drizzle/dist/index.js`);
  let schema: Record<string, unknown>;
  if (kind === "sqlite") schema = await import(`${repo}/examples/data-model/src/services/database/schema/index.ts`);
  else {
    const { pgTable, serial, text, boolean, integer, uniqueIndex } = await import(`${app}/drizzle-orm/pg-core/index.js`);
    schema = {
      users: pgTable("users", { id: serial().primaryKey(), email: text().notNull().unique(), active: boolean().notNull().default(true) }),
      memberships: pgTable("memberships", { id: serial().primaryKey(), organizationId: text().notNull(), userId: integer().notNull(), role: text().notNull() }, (t: any) => [uniqueIndex("membership_identity").on(t.organizationId, t.userId)]),
    };
  }
  const connection = kind === "sqlite" ? { entry: "default", adapterId: "sqlite", path: ":memory:" } : { entry: "default", adapterId: "postgres", url: urls.postgres };
  const active = await activateDrizzleService(defineDrizzleService({ schema }), {}, { isolated: true, connection });
  const ddl = kind === "sqlite"
    ? ["create table users (id integer primary key autoincrement, email text not null unique, active integer not null default 1)"]
    : ["drop table if exists memberships, users cascade", "create table users (id serial primary key, email text not null unique, active boolean not null default true)"];
  for (const statement of ddl) await (active.client as any).$client[kind === "sqlite" ? "run" : "unsafe"](statement);
  const users = active.context.users;
  return [{
    update: (id) => users.update({ where: { id }, data: { active: true } }),
    insert: (email) => users.insert({ data: { email } }),
    delete: (id) => users.delete({ where: { id } }),
  }, () => active.close()];
};

const mikroOps = async (): Promise<[Ops, () => Promise<void>]> => {
  const orm = await openOrm(kind);
  const db = makeDb(orm.em.fork(), { users: User, memberships: Membership } as never);
  return [{
    update: (id) => db.users.update({ where: { id }, data: { active: true } }),
    insert: (email) => db.users.insert({ data: { email } }) as never,
    delete: (id) => db.users.delete({ where: { id } }),
  }, () => orm.close(true)];
};

const results = [];
for (const [label, open] of [["drizzle", drizzleOps], ["mikroorm", mikroOps]] as const) {
  const [ops, close] = await open();
  try { results.push(await measure(label, ops)); } finally { await close(); }
}
const ratio = (a: number, b: number) => +(a / b).toFixed(2);
console.log(JSON.stringify({ kind, bun: (globalThis as any).Bun.version, rounds: ROUNDS, results, ratio: { update: ratio(results[1]!.updateMedianMs, results[0]!.updateMedianMs), delete: ratio(results[1]!.deleteMedianMs, results[0]!.deleteMedianMs) } }));
