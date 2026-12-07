/**
 * 0.6: a MikroORM migration generated on a Postgres database that also holds RelKit's `relkit_*` tables
 * (from `postgresBackendSql`, in `results/relkit-backend.sql`) and `drizzle.__drizzle_migrations`.
 */
import { readFileSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MikroORM, type Options } from "@mikro-orm/core";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { Migrator } from "@mikro-orm/migrations";
import { Membership, User } from "./entities.ts";
import { urls } from "./orm.ts";

const setup = async () => {
  const orm = await MikroORM.init({ driver: PostgreSqlDriver, clientUrl: urls.postgres, entities: [User, Membership] } as Options);
  const connection = orm.em.getConnection();
  await connection.execute("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public");
  await connection.execute(readFileSync(new URL("../results/relkit-backend.sql", import.meta.url), "utf8"));
  await connection.execute('create schema drizzle; create table drizzle."__drizzle_migrations" (id serial primary key, hash text not null, created_at bigint)');
  await connection.execute('create table public.users (id serial primary key, email varchar(255) not null unique, active boolean not null default true)');
  await orm.close(true);
};

const variants: Record<string, Record<string, unknown>> = {
  none: {},
  skipTables: { skipTables: [/^relkit_/] },
  ignoreSchema: { ignoreSchema: ["drizzle"] },
  both: { skipTables: [/^relkit_/], ignoreSchema: ["drizzle"] },
};
const out: Record<string, unknown> = {};
for (const [name, schemaGenerator] of Object.entries(variants)) {
  await setup();
  const dir = mkdtempSync(join(tmpdir(), "spike-mig-"));
  const orm = await MikroORM.init({ driver: PostgreSqlDriver, clientUrl: urls.postgres, entities: [User, Membership], extensions: [Migrator], schemaGenerator, migrations: { path: dir, emit: "js" } } as Options);
  const result = await orm.migrator.create(dir);
  const statements = result.diff.up;
  out[name] = {
    statements: statements.length,
    touchesRelkit: statements.filter((s) => s.includes("relkit_")).map((s) => s.slice(0, 80)),
    touchesDrizzle: statements.filter((s) => s.toLowerCase().includes("drizzle")).map((s) => s.slice(0, 80)),
    appStatements: statements.filter((s) => !s.includes("relkit_") && !s.toLowerCase().includes("drizzle")).map((s) => s.slice(0, 100)),
    files: readdirSync(dir),
  };
  await orm.close(true);
}
console.log(JSON.stringify(out, null, 1));
