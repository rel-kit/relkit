/** Covers a Drizzle service that opens its client from the application's `database` entry. */
import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { defineApp, defineEnv } from "relkit/config";
import { sqlite } from "relkit/database";
import { activateDrizzleService } from "../src/activation.js";
import { databaseEntryConnection } from "../src/entry-client.js";
import { defineDrizzleService } from "../src/service.js";

const records = sqliteTable("records", { id: integer().primaryKey() });
const env = defineEnv({});

test("a sqlite() entry resolves its path from DATABASE_PATH, named or by the selection rule", () => {
  const single = defineApp({ env, database: { main: sqlite() } });
  expect(databaseEntryConnection(single, undefined, { DATABASE_PATH: "a.sqlite" })).toEqual({
    entry: "main",
    adapterId: "sqlite",
    path: "a.sqlite",
  });
  const two = defineApp({ env, database: { default: sqlite(), audit: sqlite() } });
  const values = { DATABASE_PATH: "main.sqlite", AUDIT_DATABASE_PATH: "audit.sqlite" };
  expect(databaseEntryConnection(two, undefined, values)?.path).toBe("main.sqlite");
  expect(databaseEntryConnection(two, "audit", values)?.path).toBe("audit.sqlite");
  expect(databaseEntryConnection(defineApp({ env }), undefined, {})).toBeUndefined();
});

test("a service without client opens the entry's file and closes it", async () => {
  const folder = await mkdtemp(join(tmpdir(), "relkit-drizzle-entry-"));
  try {
    const path = join(folder, "data.sqlite");
    const setup = new Database(path);
    setup.run("create table records (id integer primary key)");
    setup.close();
    const service = defineDrizzleService({ schema: { records } });
    const application = defineApp({ env, database: { default: sqlite() } });
    const connection = databaseEntryConnection(application, undefined, { DATABASE_PATH: path });
    const activation = await activateDrizzleService(
      service,
      {},
      { isolated: true, ...(connection === undefined ? {} : { connection }) },
    );
    await activation.context.records.insert({ data: { id: 7 } });
    await activation.close();
    const check = new Database(path);
    expect(check.query("select id from records").all()).toEqual([{ id: 7 }]);
    check.close();
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("a given client wins over the database entry", async () => {
  let opened = 0;
  const service = defineDrizzleService({
    schema: { records },
    client: () => {
      opened++;
      const memory = new Database(":memory:");
      memory.run("create table records (id integer primary key)");
      return drizzle({ client: memory });
    },
    dispose: (client) => client.$client.close(),
  });
  const connection = { entry: "default", adapterId: "sqlite", path: "/nonexistent/x.sqlite" };
  const activation = await activateDrizzleService(service, {}, { isolated: true, connection });
  try {
    await activation.context.records.insert({ data: { id: 1 } });
    expect(await activation.context.records.findMany()).toEqual([{ id: 1 }]);
    expect(opened).toBe(1);
  } finally {
    await activation.close();
  }
});
