/**
 * The auth entity generator writes one fixed piece of entity code per Better Auth field attribute
 * (design decision 10). Each rule has a golden file; `RELKIT_UPDATE_GOLDEN=1` rewrites them.
 */
import { expect, test } from "bun:test";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getAuthTables } from "better-auth/db";
import { organization } from "better-auth/plugins";
import { renderAuthEntities } from "../../src/auth/auth-entities-render.js";
import type { AuthTable } from "../../src/auth/auth-entities.types.js";

const GOLDEN = join(import.meta.dir, "golden");
const options = { numericIds: false, configFile: "better-auth.ts" };

/** Compares the output with its golden file, or rewrites it. */
async function golden(name: string, source: string) {
  const path = join(GOLDEN, `${name}.golden`);
  if (process.env.RELKIT_UPDATE_GOLDEN === "1") await writeFile(path, source);
  expect(source).toBe(await readFile(path, "utf8"));
}

const tables = (config: object) =>
  getAuthTables(config as never) as unknown as Record<string, AuthTable>;

test("string, boolean, date, unique, nullable, references and the added string id", async () => {
  await golden(
    "core",
    renderAuthEntities(tables({ emailAndPassword: { enabled: true } }), options).source,
  );
});

test("number, bigint, json, string[], number[], enum and custom fields", async () => {
  const config = {
    user: {
      additionalFields: {
        locale: { type: "string", required: false },
        age: { type: "number", required: false },
        visits: { type: "number", bigint: true, required: false },
        settings: { type: "json", required: false },
        tags: { type: "string[]", required: false },
        scores: { type: "number[]", required: false },
        role: { type: ["user", "admin"], required: false },
      },
    },
  };
  await golden("field-types", renderAuthEntities(tables(config), options).source);
});

test("the organization plugin: indexes, inverse relations and references without onDelete", async () => {
  const output = renderAuthEntities(
    tables({ plugins: [organization({ teams: { enabled: true } })] }),
    options,
  );
  await golden("organization", output.source);
  expect(output.entities.map((entity) => entity.name)).toContain("AuthMember");
});

test("numeric ids: t.id() and integer references", async () => {
  const config = { advanced: { database: { generateId: "serial" } } };
  await golden(
    "numeric-ids",
    renderAuthEntities(tables(config), { ...options, numericIds: true }).source,
  );
});

test("pinned table and column names are preserved", async () => {
  const config = {
    user: { modelName: "users", fields: { email: "email_address" } },
    session: { modelName: "sessions" },
  };
  const output = renderAuthEntities(tables(config), options);
  await golden("pinned-names", output.source);
  expect(output.source).toContain("email_address: t.string().unique(),");
  expect(output.source).toContain('table: "users"');
});

test("each onDelete value and table indexes", async () => {
  const ref = (onDelete?: string) => ({
    type: "string",
    references: { model: "user", field: "id", ...(onDelete === undefined ? {} : { onDelete }) },
  });
  const handmade: Record<string, AuthTable> = {
    user: { modelName: "user", fields: { name: { type: "string" } } },
    link: {
      modelName: "link",
      fields: {
        cascadeId: ref("cascade"),
        noActionId: ref("no action"),
        restrictId: ref("restrict"),
        setNullId: { ...ref("set null"), required: false },
        setDefaultId: ref("set default"),
        defaultId: ref(),
        slug: { type: "string" },
        kind: { type: "string" },
      },
      indexes: [
        { fields: ["slug", "kind"], unique: true, name: "link_slug_kind" },
        { fields: ["kind"], name: "link_kind" },
      ],
    },
  };
  await golden("on-delete-indexes", renderAuthEntities(handmade, options).source);
});

test("a type with no rule fails with RELKIT_AUTH_FIELD_UNSUPPORTED, naming the table, field and type", () => {
  const handmade: Record<string, AuthTable> = {
    user: { modelName: "user", fields: { photo: { type: "blob" } } },
  };
  expect(() => renderAuthEntities(handmade, options)).toThrow(
    /RELKIT_AUTH_FIELD_UNSUPPORTED: user\.photo has type "blob"/u,
  );
});

test("a model or field name that is not an identifier fails before it reaches the generated code", () => {
  const field: Record<string, AuthTable> = {
    user: { modelName: "user", fields: { "x: 1 }); evil(); ({ y": { type: "string" } } },
  };
  expect(() => renderAuthEntities(field, options)).toThrow(
    /RELKIT_AUTH_FIELD_UNSUPPORTED: field .* is not a TypeScript identifier/u,
  );
  const model: Record<string, AuthTable> = {
    "user-x": { modelName: "user", fields: { name: { type: "string" } } },
  };
  expect(() => renderAuthEntities(model, options)).toThrow(/model user-x .* not a TypeScript/u);
});

test("strings pasted into the generated code are escaped JSON", () => {
  const handmade: Record<string, AuthTable> = {
    user: { modelName: "users</script> ", fields: { name: { type: "string" } } },
  };
  const { source } = renderAuthEntities(handmade, options);
  expect(source).toContain('table: "users\\u003c\\u002fscript\\u003e\\u2028"');
  expect(source).not.toContain("</script>");
});

test("two runs write the same bytes, and a config change changes the hash", () => {
  const config = { plugins: [organization()] };
  const first = renderAuthEntities(tables(config), options);
  const second = renderAuthEntities(tables(config), options);
  expect(second.source).toBe(first.source);
  expect(renderAuthEntities(tables({}), options).hash).not.toBe(first.hash);
});

test("the generated organization entities open on SQLite, create their tables and hold a session row", async () => {
  const { rm } = await import("node:fs/promises");
  const output = renderAuthEntities(
    tables({ plugins: [organization({ teams: { enabled: true } })] }),
    options,
  );
  // Beside the package, so `relkit/database` resolves from the generated file.
  const file = join(import.meta.dir, `.generated-${process.pid}.ts`);
  await writeFile(file, output.source);
  try {
    const { authEntities } = (await import(file)) as { authEntities: Record<string, object> };
    const { defineDatabase } = await import("relkit/database");
    const { activateDatabaseService } = await import("relkit/database/server");
    const { sqliteDialect } = await import("relkit/runtime/bun/sqlite");
    const active = await activateDatabaseService(
      defineDatabase({ entities: authEntities as never }),
      {
        connection: { entry: "default", adapterId: "sqlite", path: ":memory:" },
        sqliteDialect,
      },
    );
    try {
      await active.createSchema();
      const database = active.context as unknown as Record<
        string,
        {
          insert(args: object): Promise<Record<string, unknown>>;
          findOne(args: object): Promise<Record<string, unknown> | null>;
        }
      >;
      const now = new Date();
      await database.authUsers!.insert({
        data: {
          id: "u1",
          name: "N",
          email: "n@example.com",
          emailVerified: false,
          createdAt: now,
          updatedAt: now,
        },
      });
      await database.authSessions!.insert({
        data: {
          id: "s1",
          token: "t",
          userId: "u1",
          expiresAt: now,
          createdAt: now,
          updatedAt: now,
        },
      });
      expect((await database.authSessions!.findOne({ where: { token: "t" } }))?.userId).toBe("u1");
    } finally {
      await active.close();
    }
  } finally {
    await rm(file, { force: true });
  }
});
