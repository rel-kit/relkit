/**
 * An imported service's entities on MongoDB (design D15; task 5.6), with `RELKIT_TEST_MONGO_URL`
 * naming a replica set. MongoDB has no schema diff and no snapshot: `relkit db migrate create`
 * writes a blank migration to fill in by hand, and `up` creates the indexes of the import's
 * prefixed collections beside the application's own. After the package's next version adds an
 * indexed field, the next `up` creates that index with no migration file; a vector index of the
 * import gets its search index in the next file `create` writes, on the prefixed collection.
 */
import { afterEach, expect, test } from "bun:test";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  acquireMongo,
  type TestMongo,
} from "../../integrations/packages/mongodb/tests/mongo-harness.ts";
import { registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { build } from "../compiler/library-build-fixture.ts";
import { migrate } from "./imported-service-dialects.ts";
import { builtPackage, importingApp } from "./imported-service-fixture.ts";

registerCommandCleanup();

const MONGO_URL = process.env.RELKIT_TEST_MONGO_URL;

let stop: (() => Promise<void>) | undefined;
afterEach(async () => {
  await stop?.();
  stop = undefined;
});

/** Rewrites files of a copy: each path with its replacements, in order. */
async function rewrite(
  root: string,
  files: Readonly<Record<string, readonly (readonly [string, string])[]>>,
): Promise<void> {
  for (const [path, pairs] of Object.entries(files)) {
    let text = await readFile(join(root, path), "utf8");
    for (const [from, to] of pairs) {
      if (!text.includes(from)) throw new Error(`${path} has no ${from}`);
      text = text.replaceAll(from, to);
    }
    await writeFile(join(root, path), text);
  }
}

/** A `mongo()` entry in place of `sqlite()`. */
const MONGO_CONFIG: readonly (readonly [string, string])[] = [
  ['import { sqlite } from "relkit/database";', 'import { mongo } from "@relkit/mongodb";'],
  ["sqlite()", "mongo()"],
];
/** MongoDB entities take an ObjectId key, which travels as a string. */
const OBJECT_ID: readonly (readonly [string, string])[] = [["t.id()", 't.id("objectId")']];
const STRING_ID: readonly (readonly [string, string])[] = [["s.number()", "s.string()"]];

/** The fixture package on MongoDB. */
const PACKAGE_FILES = {
  "relkit.config.ts": MONGO_CONFIG,
  "src/services/moyasar/entities/payment.entity.ts": OBJECT_ID,
  "src/services/moyasar/entities/refund.entity.ts": OBJECT_ID,
  "src/services/moyasar/functions/record.function.ts": [["id: s.number()", "id: s.string()"]],
  "src/services/moyasar/functions/refund.function.ts": [
    ["payment: s.number()", "payment: s.string()"],
  ],
} as const;

/** The importing application on MongoDB. */
const APP_FILES = {
  "relkit.config.ts": MONGO_CONFIG,
  "src/services/database/entities/customer.entity.ts": OBJECT_ID,
  "src/services/database/entities/payment.entity.ts": OBJECT_ID,
  "src/services/shop/functions/register.function.ts": STRING_ID,
  "src/services/shop/functions/tamper.function.ts": [["id: s.number()", "id: s.string()"]],
} as const;

/** The migration files of a folder, oldest first. */
async function migrationFiles(folder: string): Promise<readonly string[]> {
  return (await readdir(folder)).filter((file) => file.endsWith(".ts")).sort();
}

/** The indexed fields of a collection, as `field` or `field+field`. */
async function indexes(database: TestMongo, collection: string): Promise<readonly string[]> {
  const found = await database.db.collection(collection).indexes();
  return found.map((index) => Object.keys(index.key).join("+")).sort();
}

test.skipIf(MONGO_URL === undefined)(
  "mongodb: the import's collections get their indexes on up, and an upgrade's new index",
  async () => {
    const packageRoot = await builtPackage("entities-package", (root) =>
      rewrite(root, PACKAGE_FILES),
    );
    const root = await importingApp(packageRoot, "import-entities-app");
    await rewrite(root, APP_FILES);
    const manifest = join(root, "package.json");
    const declared = JSON.parse(await readFile(manifest, "utf8")) as {
      dependencies?: Record<string, string>;
    };
    declared.dependencies = { ...declared.dependencies, "@relkit/mongodb": "workspace:*" };
    await writeFile(manifest, JSON.stringify(declared, null, 2));
    const database = (await acquireMongo(MONGO_URL))!;
    stop = database.close;
    const env = { MONGO_URL: database.url };
    const folder = join(root, "src/services/database/migrations");

    // A blank migration: MongoDB has no schema diff, and no snapshot is written.
    const created = await migrate(root, env, "create", "--name", "imported");
    expect(created.code, created.output).toBe(0);
    expect(created.output).toContain("MongoDB has no schema diff: fill it in by hand");
    expect(await readdir(folder)).not.toContain(".snapshot.json");
    expect(await migrationFiles(folder)).toHaveLength(1);
    expect(await readFile(join(folder, (await migrationFiles(folder))[0]!), "utf8")).toContain(
      "write this migration's changes by hand",
    );
    const up = await migrate(root, env, "up");
    expect(up.code, up.output).toBe(0);
    expect(await indexes(database, "payments_payments")).toEqual(["_id", "orderId"]);
    // A relation has no index of its own on MongoDB: the collection exists with its key only.
    expect(await indexes(database, "payments_refunds")).toEqual(["_id"]);
    // The application's own collections keep their names and indexes.
    expect(await indexes(database, "customers")).toEqual(["_id", "orderId"]);

    // The package's next version indexes a new field: `up` creates it, with no migration file.
    await rewrite(packageRoot, {
      "src/services/moyasar/entities/payment.entity.ts": [
        ["email: t.string(),", 'email: t.string(),\n  status: t.string().default("paid").index(),'],
      ],
      "package.json": [['"1.2.0"', '"1.3.0"']],
    });
    const rebuilt = await build(packageRoot);
    expect(rebuilt.code, rebuilt.output).toBe(0);
    const upgraded = await migrate(root, env, "up");
    expect(upgraded.code, upgraded.output).toBe(0);
    expect(await indexes(database, "payments_payments")).toEqual(["_id", "orderId", "status"]);
    expect(await migrationFiles(folder)).toHaveLength(1);

    // A vector index of the import: `create` writes its search index on the prefixed collection.
    // Running it needs MongoDB's search process (mongot), which this server does not have.
    await rewrite(packageRoot, {
      "src/services/moyasar/entities/payment.entity.ts": [
        ["email: t.string(),", "email: t.string(),\n  embedding: t.vector(3).nullable(),"],
        ["}));", '}), { indexes: [{ on: "embedding", type: "vector", distance: "cosine" }] });'],
      ],
      "package.json": [['"1.3.0"', '"1.4.0"']],
    });
    const vector = await build(packageRoot);
    expect(vector.code, vector.output).toBe(0);
    expect((await migrate(root, env, "create", "--name", "vector")).code).toBe(0);
    const files = await migrationFiles(folder);
    const search = await readFile(join(folder, files.at(-1)!), "utf8");
    expect(search).toContain('"collection": "payments_payments"');
    expect(search).toContain('await this.dropSearchIndex("payments_payments", ');
  },
  300_000,
);
