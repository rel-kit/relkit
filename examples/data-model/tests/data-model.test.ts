/**
 * Runs the example's entities on the schema its first, historical migration created: CRUD, extend methods,
 * keys, transactions and functions. It runs on Bun, Node 22 and Node 24, with the SQLite dialect
 * of the runtime it runs on.
 */
import { expect, test } from "vitest";
import { Effect } from "effect";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { raw, sql } from "relkit/database";
import { activateDatabaseService } from "relkit/database/server";
import { database } from "@app/services/database/service.js";
import { verifyDataModelCrud, verifyCompositeSelectors } from "./data-model-crud.js";
import { verifyDataModelContracts, verifyDataModelFunctions } from "./data-model-contracts.js";

const migrations = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../src/services/database/migrations",
);
const sqliteDialect = async (path: string) =>
  typeof (globalThis as { readonly Bun?: object }).Bun === "undefined"
    ? (await import("relkit/runtime/node/sqlite")).sqliteDialect(path)
    : (await import("relkit/runtime/bun/sqlite")).sqliteDialect(path);

/**
 * Applies the statements of the example's historical migration folders, as its database was created.
 * @param query - Runs one statement.
 * @returns Completion after every statement ran.
 */
async function applyMigrations(query: (text: string) => Promise<object>): Promise<void> {
  // The historical migrations are folders; the files beside them are relkit/database's.
  const folders = (await readdir(migrations, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  for (const folder of folders.sort()) {
    const text = await readFile(join(migrations, folder, "migration.sql"), "utf8");
    for (const statement of text.split("--> statement-breakpoint")) await query(statement.trim());
  }
}

test("runs CRUD, extend methods, composite keys, transactions and functions on the migrated schema", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const root = yield* Effect.acquireRelease(
          Effect.promise(() => mkdtemp(join(tmpdir(), "relkit-data-model-"))),
          (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
        );
        const active = yield* Effect.acquireRelease(
          Effect.tryPromise(() =>
            activateDatabaseService(database, {
              connection: {
                entry: "default",
                adapterId: "sqlite",
                path: join(root, "data.sqlite"),
              },
              sqliteDialect,
            }),
          ),
          (owner) => Effect.promise(() => owner.close()),
        );
        // The existing schema comes from the historical migrations; the entities preserve its columns.
        yield* Effect.promise(() =>
          applyMigrations((text) => active.context.query(sql`${raw(text)}`)),
        );
        const user = yield* verifyDataModelCrud(active.context);
        yield* verifyCompositeSelectors(active.context, user);
        yield* verifyDataModelContracts(active.context);
        yield* verifyDataModelFunctions(active.context);
      }),
    ),
  ));

test("a database service opens nothing until it is activated", () => {
  expect(database.capability).toMatchObject({ kind: "database", opensFrom: "database" });
  expect(database.capability.entities.map((entity) => entity.name)).toEqual([
    "users",
    "memberships",
  ]);
});
