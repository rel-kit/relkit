/** 0.1: an upsert whose update differs from its create, and which unique key MySQL acts on. */
import { openOrm, type Kind } from "./orm.ts";
import { User } from "./entities.ts";

const kind = (process.argv[2] ?? "sqlite") as Kind;
const statements: string[] = [];
const orm = await openOrm(kind, { debug: ["query"], logger: (line: string) => statements.push(line.replace(/\x1b\[[0-9;]*m/g, "")) } as never);
const em = orm.em.fork() as any;
const upsert = (create: Record<string, unknown>, update: Record<string, unknown>, keys: string[]) =>
  em.createQueryBuilder(User).insert(create).onConflict(keys).merge(update).execute();
const rows = async () => (await em.find(User, {}, { orderBy: { id: "asc" }, disableIdentityMap: true })).map((u: any) => ({ id: u.id, email: u.email, active: u.active }));
const out: Record<string, unknown> = { kind };
await upsert({ email: "two@example.com", active: true }, { active: false }, ["email"]);
out.afterInsert = await rows();
statements.length = 0;
await upsert({ email: "two@example.com", active: true }, { active: false }, ["email"]);
out.statement = statements.find((s) => /insert/i.test(s));
out.afterConflict = await rows();
await em.insert(User, { email: "a@example.com" });
// Conflict on the primary key while the declared key is `email`.
try {
  await upsert({ id: 1, email: "c@example.com", active: true }, { active: true, email: "c@example.com" }, ["email"]);
  out.keyMismatch = { result: "no error", rows: await rows() };
} catch (error) {
  out.keyMismatch = { result: "error", message: String((error as Error).message).slice(0, 160) };
}
console.log(JSON.stringify(out, null, 1));
await orm.close(true);
