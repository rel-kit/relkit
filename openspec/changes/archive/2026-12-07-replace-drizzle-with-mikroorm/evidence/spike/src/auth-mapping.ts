/** 0.2: the field types of the pinned better-auth, through the decision-10 mapping, as Postgres DDL. */
import { getAuthTables } from "better-auth/db";
import { organization } from "better-auth/plugins";
import { MikroORM, type Options } from "@mikro-orm/core";
import { authEntities } from "./auth-entities.ts";
import { mikroOrmAdapter } from "./auth-adapter.ts";
import { betterAuth } from "better-auth";
import { urls } from "./orm.ts";

const config = {
  advanced: { database: { generateId: "serial" } },
  plugins: [organization({ teams: { enabled: true } })],
  user: {
    additionalFields: {
      settings: { type: "json", required: false },
      tags: { type: "string[]", required: false },
      scores: { type: "number[]", required: false },
      visits: { type: "number", bigint: true, required: false },
      role: { type: ["user", "admin"], required: false },
    },
  },
};
const tables = getAuthTables(config as never) as Record<string, any>;
const onDelete = new Set<string>();
const types = new Set<string>();
for (const table of Object.values(tables)) for (const field of Object.values(table.fields) as any[]) {
  types.add(Array.isArray(field.type) ? "enum[]" : `${field.type}${field.bigint ? "+bigint" : ""}`);
  if (field.references) onDelete.add(field.references.onDelete ?? "(none)");
}
const indexes = Object.fromEntries(Object.entries(tables).filter(([, t]) => t.indexes?.length).map(([k, t]) => [k, t.indexes]));
const entities = authEntities(tables, true);
const orm = await MikroORM.init({ driver: (await import("@mikro-orm/postgresql")).PostgreSqlDriver, clientUrl: urls.postgres, entities: Object.values(entities) } as Options);
const ddl = await orm.schema.getCreateSchemaSQL();
const pick = (table: string) => ddl.split(";").filter((s) => s.includes(`"${table}"`)).map((s) => s.trim()).join(";\n");
await orm.schema.refresh();
const auth = betterAuth({ ...config, secret: "spike-secret-spike-secret-spike-secret", baseURL: "http://localhost:3000", emailAndPassword: { enabled: true }, database: mikroOrmAdapter(orm, entities, true) } as never);
const signUp = await (auth.api as any).signUpEmail({ body: { email: "n@example.com", password: "correct-horse-battery", name: "N", settings: { theme: "dark" }, tags: ["a", "b"], scores: [1, 2], visits: 9007199254740993n.toString(), role: "admin" }, returnHeaders: true });
const session = await (auth.api as any).getSession({ headers: new Headers({ cookie: signUp.headers.get("set-cookie").split(";")[0] }) });
const roundTrip = { id: session.user.id, settings: session.user.settings, tags: session.user.tags, scores: session.user.scores, visits: session.user.visits, role: session.user.role };
const stored = (await orm.em.getConnection().execute('select "settings", "tags", "scores", "visits", "role" from "user"'))[0];
console.log(JSON.stringify({ roundTrip, stored, types: [...types], onDelete: [...onDelete], tableIndexes: indexes, userDdl: pick("user"), sessionDdl: pick("session"), memberDdl: pick("member") }, (_k, v) => (typeof v === "bigint" ? `${v}n` : v), 1));
await orm.close(true);
