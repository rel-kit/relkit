/**
 * `relkit add auth <plugin>`, `relkit auth generate` and `relkit remove auth <plugin>` on a SQLite
 * application of `relkit/database`: each writes the config, the entities and one migration and
 * applies nothing; the migration that drops a plugin's tables is never applied for you.
 */
import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdir, readdir, readFile, symlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { databaseApp, run, write } from "../database/database-migrate.fixture.js";

const repository = resolve(import.meta.dir, "../../../..");

/** The fixture app with a Better Auth config beside an auth service. */
async function authApp(config = "") {
  const root = await databaseApp();
  await symlink(
    join(repository, "packages/better-auth/node_modules/better-auth"),
    join(root, "node_modules/better-auth"),
  );
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  manifest.dependencies["better-auth"] = "*";
  await write(root, "package.json", JSON.stringify(manifest));
  await write(
    root,
    "src/services/auth/better-auth.ts",
    `import { betterAuth } from "better-auth";\n\nexport const auth = betterAuth({\n  baseURL: "http://127.0.0.1:3000",\n  emailAndPassword: { enabled: true },${config}\n});\n`,
  );
  return { root, env: { DATABASE_PATH: join(root, "data/app.sqlite") } };
}

const migrations = async (root: string) =>
  (await readdir(join(root, "src/services/store/migrations"))).filter((file) =>
    file.endsWith(".ts"),
  );
const tables = (root: string) => {
  const db = new Database(join(root, "data/app.sqlite"));
  try {
    return db
      .query("select name from sqlite_master where type = 'table'")
      .all()
      .map((row: any) => row.name as string);
  } finally {
    db.close();
  }
};

test("add auth, generate and remove auth each write the config, the entities and one migration, applying nothing", async () => {
  const { root, env } = await authApp();
  const generated = await run(root, ["auth", "generate"], env);
  expect(generated).toMatchObject({ code: 0, json: { ok: true, registered: true } });
  expect(generated.json.migration).toMatch(/_auth\.ts$/);
  const service = await readFile(join(root, "src/services/store/service.ts"), "utf8");
  expect(service).toContain("...authEntities");
  expect(
    await readFile(join(root, "src/services/store/entities/auth.entities.ts"), "utf8"),
  ).toContain("export const AuthUser");
  expect(tables(root)).not.toContain("user");

  const again = await run(root, ["auth", "generate"], env);
  expect(again).toMatchObject({ code: 0, json: { ok: true, changes: [] } });
  expect(again.json.migration).toBeUndefined();
  expect(await migrations(root)).toHaveLength(1);

  const added = await run(root, ["add", "auth", "organization"], env);
  expect(added).toMatchObject({
    code: 0,
    json: { ok: true, configChanged: true, plugin: "organization" },
  });
  expect(added.json.migration).toMatch(/_auth_organization\.ts$/);
  expect(added.json.changes.map((change: { name: string }) => change.name)).toEqual(
    expect.arrayContaining(["AuthOrganization", "AuthMember", "AuthInvitation", "AuthSession"]),
  );
  const config = await readFile(join(root, "src/services/auth/better-auth.ts"), "utf8");
  expect(config).toContain('import { organization } from "better-auth/plugins";');
  expect(config).toContain("plugins: [organization()]");
  expect(tables(root)).not.toContain("organization");

  expect((await run(root, ["db", "migrate", "up"], env)).json.applied).toHaveLength(2);
  const removed = await run(root, ["remove", "auth", "organization"], env);
  expect(removed).toMatchObject({ code: 0, json: { ok: true, destructive: true } });
  expect(removed.json.migration).toMatch(/_auth_remove_organization\.ts$/);
  expect(await readFile(join(root, "src/services/auth/better-auth.ts"), "utf8")).not.toContain(
    "organization",
  );
  // Created, not applied: the tables are still there and the migration is pending.
  expect(tables(root)).toContain("organization");
  const status = await run(root, ["db", "migrate", "status"], env);
  expect(status.json.pending).toHaveLength(1);
}, 120_000);

test("a field type with no rule fails with RELKIT_AUTH_FIELD_UNSUPPORTED and writes nothing", async () => {
  const { root, env } = await authApp(
    `\n  user: { additionalFields: { photo: { type: "blob" } } },`,
  );
  const failed = await run(root, ["auth", "generate"], env);
  expect(failed).toMatchObject({
    code: 2,
    json: { error: { code: "RELKIT_AUTH_FIELD_UNSUPPORTED" } },
  });
  expect(failed.json.error.message).toContain("user.photo");
  expect(await readdir(join(root, "src/services/store"))).toEqual(["service.ts"]);
}, 60_000);

test("check and dev fail with RELKIT_AUTH_ENTITIES_STALE when the config enables what the file lacks", async () => {
  const { root, env } = await authApp();
  expect((await run(root, ["auth", "generate"], env)).code).toBe(0);
  const file = join(root, "src/services/auth/better-auth.ts");
  const config = await readFile(file, "utf8");
  await write(
    root,
    "src/services/auth/better-auth.ts",
    `import { organization } from "better-auth/plugins";\n${config.replace("emailAndPassword: { enabled: true },", "emailAndPassword: { enabled: true },\n  plugins: [organization()],")}`,
  );
  for (const args of [["check"], ["dev", "--port", "3499"]]) {
    const stale = await run(root, args, env);
    expect(stale).toMatchObject({
      code: 1,
      json: { error: { code: "RELKIT_AUTH_ENTITIES_STALE" } },
    });
    const message: string = stale.json.error.message;
    expect(message).toContain("the file has no AuthOrganization, AuthMember, AuthInvitation");
    expect(message).toContain("AuthSession.activeOrganizationId");
    expect(message).not.toContain("relkit auth generate");
    expect(stale.json.error.fix).toContain("`relkit auth generate`");
  }
}, 120_000);

test("auth generate on tables made before RelKit's migrations asks to adopt them first and writes no migration", async () => {
  const { root, env } = await authApp();
  await mkdir(join(root, "data"), { recursive: true });
  const db = new Database(env.DATABASE_PATH);
  db.run("create table items (id integer primary key, title text not null)");
  db.close();
  const generated = await run(root, ["auth", "generate"], env);
  expect(generated).toMatchObject({
    code: 1,
    json: { error: { code: "RELKIT_DB_MIGRATE_FAILED" } },
  });
  expect(generated.json.error.message).toContain("(items)");
  expect(generated.json.error.message).toContain("relkit db migrate create --initial");
  expect(await migrations(root).catch(() => [])).toEqual([]);
}, 60_000);

test("a database failure keeps its code and names the files written before it", async () => {
  const { root } = await authApp();
  await mkdir(join(root, "data/app.sqlite"), { recursive: true });
  const failed = await run(root, ["auth", "generate"], {
    DATABASE_PATH: join(root, "data/app.sqlite"),
  });
  expect(failed).toMatchObject({ code: 1, json: { error: { code: "RELKIT_DB_MIGRATE_FAILED" } } });
  expect(failed.json.error.message).toContain(
    "The command failed after it wrote src/services/store/entities/auth.entities.ts, src/services/store/service.ts.",
  );
  expect(failed.json.error.causes).toHaveLength(1);
}, 60_000);

test("a Better Auth config that does not load names its own error", async () => {
  const { root, env } = await authApp();
  await write(root, "src/services/auth/better-auth.ts", 'throw new Error("no luck");\n');
  const failed = await run(root, ["auth", "generate"], env);
  expect(failed).toMatchObject({ code: 2, json: { error: { code: "RELKIT_AUTH_CONFIG" } } });
  expect(JSON.stringify(failed.json.error.causes)).toContain("no luck");
}, 60_000);
