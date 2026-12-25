/**
 * The first migration of an application that adds the notifications service (Labs, design D3), on
 * SQLite and, with `RELKIT_TEST_POSTGRES_URL` and `RELKIT_TEST_MYSQL_URL`, on Postgres and MySQL: one
 * file creates the service's five tables and names no table of the application.
 */
import { expect, test } from "bun:test";
import { cp, readdir, readFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { DIALECTS, migrate, MYSQL } from "./imported-service-dialects.ts";

registerCommandCleanup();

const FIXTURE = "tests/compiler/fixtures/notifications";
/** What defines a notification, or uses the service: the application has none of it at first. */
const ADDED = [
  "src/services/alerts",
  "src/services/reports",
  "src/services/notifications",
  "src/services/orders/notifications",
  "src/services/orders/functions",
  "src/services/orders/service.ts",
  "src/routes",
];

for (const dialect of [...DIALECTS, ...MYSQL])
  test(`${dialect.name}: adding the service is one migration of its five tables`, async () => {
    const root = await copyProject(FIXTURE);
    for (const path of ADDED) await rm(join(root, path), { recursive: true });
    const env = await dialect.prepare(root);
    const folder = join(root, "src/services/database/migrations");
    const files = async () => (await readdir(folder)).filter((name) => name.endsWith(".ts"));
    const run = async (...args: string[]) => {
      const { code, output } = await migrate(root, env, ...args);
      expect(code, output).toBe(0);
    };
    await run("create", "--name", "own");
    await run("up");
    const own = await files();
    expect(await readFile(join(folder, own[0]!), "utf8")).toMatch(/create table\W+orders\W/u);

    for (const path of ADDED)
      await cp(resolve(FIXTURE, path), join(root, path), { recursive: true });
    await run("create", "--name", "notifications");
    const added = (await files()).filter((name) => !own.includes(name));
    expect(added).toHaveLength(1);
    const up = (await readFile(join(folder, added[0]!), "utf8")).split(/\bdown\b/u)[0]!;
    const named = (pattern: RegExp) => [...up.matchAll(pattern)].map((match) => match[1]!);
    expect(named(/create table\W+(\w+)/gu).sort()).toEqual([
      "alerts_deliveries",
      "alerts_devices",
      "alerts_items",
      "alerts_memberships",
      "alerts_preferences",
    ]);
    // An index or a later change of a table names it too.
    const touched = named(/(?:alter table|drop table|\bon)\W+(\w+)/gu);
    expect(touched.filter((table) => !table.startsWith("alerts_"))).toEqual([]);
    await run("up");
  }, 120_000);
