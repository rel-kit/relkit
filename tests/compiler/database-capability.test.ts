/**
 * The graph capability `database`: the service of `relkit/database` lists its entities and the
 * Drizzle service, until it is removed, its tables, under one kind; neither serializes an ORM
 * object, and the graph JSON round-trips unchanged.
 */
import { expect, test } from "bun:test";
import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { defineEnv } from "relkit/config";
import { defineDatabase, defineEntity, sqlite } from "relkit/database";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import { defineApp } from "../../packages/relkit/src/app/define-app.ts";
import { defineDrizzleService } from "../../packages/drizzle/src/service.ts";

const app = defineApp({
  id: "db",
  env: defineEnv({}),
  database: { default: sqlite(), legacy: sqlite({ path: "legacy.db" }) },
});

test("both database services carry the database capability and no ORM object", () => {
  const User = defineEntity("User", (t) => ({
    id: t.id(),
    email: t.string().unique(),
    posts: () => t.hasMany(Post, "author"),
  }));
  const Post = defineEntity("Post", (t) => ({ id: t.id(), author: () => t.belongsTo(User) }));
  const service = defineDatabase({
    id: "main",
    entities: { users: User, posts: Post },
    default: true,
  });
  const legacy = defineDrizzleService({
    id: "legacy",
    schema: { records: sqliteTable("records", { id: integer().primaryKey() }) },
    connection: "legacy",
  });
  const result = normalizeCompilation({ descriptors: [app, service, legacy] });
  const services = result.graph.nodes.filter((node) => node.kind === "service");
  const capabilities = services.map(
    (node) => (node as { capability?: { kind: string } }).capability,
  );
  expect(capabilities.map((capability) => capability?.kind)).toEqual(["database", "database"]);
  const main = capabilities.find(
    (capability) => capability !== undefined && "entities" in capability,
  ) as {
    entities: readonly { name: string; fields: readonly { name: string; kind: string }[] }[];
  };
  expect(main.entities.map((entity) => entity.name)).toEqual(["users", "posts"]);
  expect(main.entities[1]?.fields.map((field) => [field.name, field.kind])).toEqual([
    ["id", "integer"],
    ["author", "belongsTo"],
  ]);
  expect(JSON.parse(JSON.stringify(result.graph))).toEqual(result.graph);
  expect(JSON.stringify(result.graph)).not.toMatch(/EntitySchema|MikroORM|drizzle:/);
});

test("a server without a database service imports no database module, so no ORM code loads", async () => {
  const { serverSourceOptions } =
    await import("../../packages/cli/src/commands/build-server-options.ts");
  const activation = {} as Parameters<typeof serverSourceOptions>[1];
  const none = serverSourceOptions({ nodes: [] } as never, activation);
  expect(none.specializedImports).toBe("");
  const User = defineEntity("Account", (t) => ({ id: t.id() }));
  const graph = normalizeCompilation({
    descriptors: [app, defineDatabase({ id: "main", entities: { accounts: User } })],
  }).graph;
  expect(serverSourceOptions(graph, activation).specializedImports).toBe(
    'import * as relkitDatabase from "relkit/database/server";',
  );
});
