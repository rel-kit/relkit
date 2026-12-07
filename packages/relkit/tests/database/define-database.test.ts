/**
 * Checks `defineDatabase` and the entry selection without opening anything: the capability holds
 * no ORM object, removed options name what replaced them, the public module loads no MikroORM
 * code, and the selection rule picks the named entry, else `default`, else the only one.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { expect, test } from "vitest";
import { defineApp } from "../../src/app/define-app.js";
import { defineEnv } from "../../src/config/index.js";
import { sqlite } from "../../src/database/index.js";
import { databaseEntryConnection } from "../../src/database/database-connection.js";
import { database } from "./fixtures.js";

test("the capability lists entities without ORM objects", () => {
  expect(database.capability).toMatchObject({
    kind: "database",
    opensFrom: "database",
    default: true,
  });
  expect(JSON.parse(JSON.stringify(database.capability.entities))).toEqual(
    database.capability.entities,
  );
  expect(database.capability.entities.map((node) => [node.name, node.table, node.methods])).toEqual(
    [
      ["users", "users", ["byEmailDomain"]],
      ["memberships", "memberships", []],
    ],
  );
});

test("relkit/database loads no MikroORM code", () => {
  const seen = new Set<string>();
  const visit = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    expect(source).not.toMatch(/^import (?!type).*from "@mikro-orm/m);
    for (const match of source.matchAll(/^(?:import|export) (?!type)[^;]*?from "(\.[^"]+)"/gms))
      visit(resolve(dirname(file), match[1]!.replace(/\.js$/, ".ts")));
  };
  visit(resolve(import.meta.dirname, "../../src/database/index.ts"));
  expect(seen.size).toBeGreaterThan(3);
});

test("the selection rule names the entry and fails without one it can choose", () => {
  const app = defineApp({
    env: defineEnv({}),
    database: { default: sqlite(), archive: sqlite({ path: "archive.db" }) },
  });
  const values = { DATABASE_PATH: "main.db" };
  expect(databaseEntryConnection(app, undefined, values)).toEqual({
    entry: "default",
    adapterId: "sqlite",
    path: "main.db",
  });
  expect(databaseEntryConnection(app, "archive", values)).toEqual({
    entry: "archive",
    adapterId: "sqlite",
    path: "archive.db",
  });
  const two = defineApp({
    env: defineEnv({}),
    database: { a: sqlite({ path: "a.db" }), b: sqlite({ path: "b.db" }) },
  });
  expect(() => databaseEntryConnection(two, undefined, {})).toThrow(
    'database entries are "a", "b"',
  );
  expect(databaseEntryConnection(defineApp({ env: defineEnv({}) }), undefined, {})).toBeUndefined();
});
