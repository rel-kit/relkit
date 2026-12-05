/** Runs the example's entities on the database its Drizzle migrations created: CRUD, extend methods, keys, transactions and functions. */
import { expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { Effect } from "effect";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { activateDatabaseService } from "relkit/database/server";
import { sqliteDialect } from "relkit/runtime/bun/sqlite";
import database from "@app/services/database/service.js";
import { verifyDataModelCrud, verifyCompositeSelectors } from "./data-model-crud.js";
import { verifyDataModelContracts, verifyDataModelFunctions } from "./data-model-contracts.js";

test("runs CRUD, extend methods, composite keys, transactions and functions on the migrated schema", () =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const root = yield* Effect.acquireRelease(
          Effect.promise(() => mkdtemp(join(tmpdir(), "relkit-data-model-"))),
          (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
        );
        const path = join(root, "data.sqlite");
        // The existing schema comes from the Drizzle migrations; the entities preserve its columns.
        const sqlite = new Database(path);
        migrate(drizzle({ client: sqlite }), {
          migrationsFolder: resolve(import.meta.dir, "../src/services/database/migrations"),
        });
        sqlite.close();
        const active = yield* Effect.acquireRelease(
          Effect.tryPromise(() =>
            activateDatabaseService(database, {
              connection: { entry: "default", adapterId: "sqlite", path },
              sqliteDialect,
            }),
          ),
          (owner) => Effect.promise(() => owner.close()),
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
