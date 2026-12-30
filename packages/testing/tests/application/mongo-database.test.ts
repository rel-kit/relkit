/**
 * MongoDB test databases: a `mongo()` entry gets a fresh, uniquely named database on the replica set
 * of `MONGO_URL`, dropped after the test, so the developer's own database is untouched and two runs
 * at once do not collide; a test application opens it as a generated project's test does; without a
 * reachable server the failure is `RELKIT_TEST_DATABASE_UNAVAILABLE` and names the variable and the
 * two commands. The live cases need `RELKIT_TEST_MONGO_URL`.
 */
import { failureOf } from "relkit/diagnostics/failure";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mongo } from "@relkit/mongodb";
import { defineApp, defineEnv } from "relkit/config";
import { createTestApplication } from "../../src/application.js";
import { createTestDatabase } from "../../src/test-database.js";
import { openMongoTestDatabase } from "../../src/test-database-mongo.js";
import { addNote, database } from "../fixtures/relkit-mongo-resource.js";

type Notes = {
  insert(args: object): Promise<object>;
  count(args: object): Promise<number>;
};
type Admin = {
  getDb(): {
    admin(): { listDatabases(): Promise<{ databases: { name: string }[] }> };
  };
};
const server = process.env["RELKIT_TEST_MONGO_URL"];

test("an unreachable server or a missing URL is RELKIT_TEST_DATABASE_UNAVAILABLE with the two commands", async () => {
  for (const url of ["", "mongodb://127.0.0.1:1/app?serverSelectionTimeoutMS=500"]) {
    const failure = await createTestDatabase(database, { kind: "mongo", url }).then(
      () => undefined,
      (error: Error & { code?: string }) => error,
    );
    expect(failure?.code).toBe("RELKIT_TEST_DATABASE_UNAVAILABLE");
    expect(failure?.message).toContain("MONGO_URL");
    expect(failureOf(failure)?.fix?.text).toContain(
      "`relkit docker` and `docker compose up -d --wait`",
    );
  }
}, 30_000);

describe.skipIf(server === undefined)("on a live MongoDB replica set", () => {
  test("a fresh database per test, dropped after it; the developer's database is untouched", async () => {
    const own = new URL(server!);
    own.pathname = "/relkit_developer";
    // The first is opened as `createTestDatabase` opens it, kept whole for its admin connection.
    const [first, second] = await Promise.all([
      openMongoTestDatabase(database, own.toString()),
      createTestDatabase(database, { kind: "mongo", url: own.toString() }),
    ]);
    const admin = (first.orm.em.getConnection() as unknown as Admin).getDb().admin();
    const names = async () =>
      (await admin.listDatabases()).databases
        .map((entry) => entry.name)
        .filter((name) => name.startsWith("relkit_"));
    let during: string[];
    try {
      await (first.context.notes as unknown as Notes).insert({ data: { title: "a" } });
      await (second.context.notes as unknown as Notes).insert({ data: { title: "b" } });
      await (second.context.notes as unknown as Notes).insert({ data: { title: "c" } });
      expect(await (first.context.notes as unknown as Notes).count({})).toBe(1);
      expect(await (second.context.notes as unknown as Notes).count({})).toBe(2);
      during = await names();
      expect(during.filter((name) => name.startsWith("relkit_test_"))).toHaveLength(2);
    } finally {
      await second.close();
    }
    expect((await names()).filter((name) => name.startsWith("relkit_test_"))).toHaveLength(1);
    expect(await names()).not.toContain("relkit_developer");
    await first.close();
  }, 120_000);

  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "relkit-testing-mongo-"));
    const resource = new URL("../fixtures/relkit-mongo-resource.ts", import.meta.url).href;
    await mkdir(join(root, "src/services/database"), { recursive: true });
    await writeFile(
      join(root, "src/services/database/service.ts"),
      `export { database } from ${JSON.stringify(resource)};`,
    );
    await mkdir(join(root, "src/routes/health"), { recursive: true });
    await writeFile(
      join(root, "src/routes/health/route.ts"),
      `export { route as ALL } from ${JSON.stringify(resource)};`,
    );
  });
  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  test("a test application on a mongo() entry, as a generated project's test", async () => {
    const previous = process.env["MONGO_URL"];
    process.env["MONGO_URL"] = server!;
    const app = defineApp({ env: defineEnv({}), database: { default: mongo() } });
    try {
      const test = await createTestApplication(app, { projectRoot: root });
      try {
        expect(await test.runtime.invoke(addNote, { title: "one" })).toEqual({ count: 1 });
        expect(await test.runtime.invoke(addNote, { title: "two" })).toEqual({ count: 2 });
      } finally {
        await test.close();
      }
    } finally {
      if (previous === undefined) delete process.env["MONGO_URL"];
      else process.env["MONGO_URL"] = previous;
    }
  }, 120_000);
});
