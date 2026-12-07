/** 0.2: sign-up, sign-in, session and an organization through the MikroORM adapter; then a missing column. */
import assert from "node:assert/strict";
import { betterAuth } from "better-auth";
import { getAuthTables } from "better-auth/db";
import { organization } from "better-auth/plugins";
import { MikroORM, type Options } from "@mikro-orm/core";
import { schemaCheckFor } from "@better-auth/core/db/internal";
import { authEntities } from "./auth-entities.ts";
import { mikroOrmAdapter } from "./auth-adapter.ts";
import { sqliteDialect, urls, type Kind } from "./orm.ts";
import { SqliteDriver } from "@mikro-orm/sql";

const kind = (process.argv[2] ?? "sqlite") as Kind;
const base = { secret: "spike-secret-spike-secret-spike-secret", baseURL: "http://localhost:3000", emailAndPassword: { enabled: true }, plugins: [organization()] };
const tables = getAuthTables(base as never);
const entities = authEntities(tables as never);
const driver = kind === "sqlite"
  ? { driver: SqliteDriver, dbName: ":memory:", driverOptions: await sqliteDialect(":memory:") }
  : { driver: (await import("@mikro-orm/postgresql")).PostgreSqlDriver, clientUrl: urls.postgres };
const orm = await MikroORM.init({ ...driver, entities: Object.values(entities) } as Options);
await orm.schema.refresh();
const auth = betterAuth({ ...base, database: mikroOrmAdapter(orm, entities) } as never);

const out: Record<string, unknown> = { kind, tables: Object.keys(tables) };
const signUp = await (auth.api as any).signUpEmail({ body: { email: "ada@example.com", password: "correct-horse-battery", name: "Ada" } });
assert.equal(signUp.user.email, "ada@example.com");
const signIn = await (auth.api as any).signInEmail({ body: { email: "ada@example.com", password: "correct-horse-battery" }, returnHeaders: true });
const cookie = signIn.headers.get("set-cookie").split(";")[0];
const headers = new Headers({ cookie });
const session = await (auth.api as any).getSession({ headers });
assert.equal(session.user.email, "ada@example.com");
const org = await (auth.api as any).createOrganization({ body: { name: "Bookshop", slug: "bookshop" }, headers });
const members = await (auth.api as any).listMembers({ query: { organizationId: org.id }, headers });
assert.equal(members.members[0].role, "owner");
await assert.rejects((auth.api as any).signInEmail({ body: { email: "ada@example.com", password: "wrong-password-123" } }));
out.flow = "sign-up, sign-in, getSession, createOrganization, listMembers, wrong password rejected";

const adapter = (await (auth as any).$context).adapter;
const check = schemaCheckFor(adapter);
out.registeredCheck = typeof check;
await check?.();
out.cleanCheck = "passes";
await orm.em.getConnection().execute(`alter table ${kind === "sqlite" ? "`session`" : '"session"'} drop column ${kind === "sqlite" ? "`ipAddress`" : '"ipAddress"'}`);
const fresh = betterAuth({ ...base, database: mikroOrmAdapter(orm, entities) } as never);
try {
  await schemaCheckFor((await (fresh as any).$context).adapter)?.();
  out.checkOnMissingColumn = "no error";
} catch (error) {
  out.checkOnMissingColumn = String((error as Error).message).slice(0, 300);
}
try {
  await (fresh.api as any).signInEmail({ body: { email: "ada@example.com", password: "correct-horse-battery" } });
  out.missingColumn = "no error";
} catch (error) {
  out.missingColumn = String((error as Error).message).slice(0, 300);
}
console.log(JSON.stringify(out, null, 1));
await orm.close(true);
