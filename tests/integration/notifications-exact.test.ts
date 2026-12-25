/**
 * The exact comparison of the notifications service's identifiers on MySQL (Labs, design D3), with
 * `RELKIT_TEST_MYSQL_URL`: the generated migration gives those columns, and no column of the
 * application, a comparison of their own; the next `create` writes nothing; and `relkit check` asks
 * for a migration when the tables were recorded without it.
 */
import { expect, test } from "bun:test";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { copyProject, registerCommandCleanup } from "../fixtures/cli/commands-core-fixture.ts";
import { migrate, MYSQL } from "./imported-service-dialects.ts";
import { cli } from "./imported-service-fixture.ts";

registerCommandCleanup();

const EXACT = [
  ["alerts_deliveries", "connection"],
  ["alerts_deliveries", "lease_owner"],
  ["alerts_deliveries", "user_id"],
  ["alerts_devices", "adapter"],
  ["alerts_devices", "address_hash"],
  ["alerts_devices", "installation_id"],
  ["alerts_devices", "user_id"],
  ["alerts_items", "idempotency_key"],
  ["alerts_items", "notification"],
  ["alerts_items", "user_id"],
  ["alerts_memberships", "group_name"],
  ["alerts_memberships", "user_id"],
  ["alerts_preferences", "notification"],
  ["alerts_preferences", "user_id"],
];

for (const dialect of MYSQL)
  test("the service's identifiers alone are compared exactly, in one migration", async () => {
    const root = await copyProject("tests/compiler/fixtures/notifications");
    const env = await dialect.prepare(root);
    const migrations = join(root, "src/services/database/migrations");
    for (const args of [["create", "--name", "all"], ["up"]]) {
      const ran = await migrate(root, env, ...args);
      expect(ran.code, ran.output).toBe(0);
    }
    const found = await dialect.query(
      root,
      `select table_name as t, column_name as c from information_schema.columns
       where table_schema = database() and collation_name = 'utf8mb4_0900_bin' order by t, c`,
    );
    expect(found.map(({ t, c }) => [t, c])).toEqual(EXACT);

    const again = await migrate(root, env, "create", "--name", "again");
    expect(again.output).toContain("No changes");
    expect((await cli(root, "check")).code).toBe(0);

    // As a version that had no exact comparison recorded the tables.
    const file = (await readdir(migrations)).find((name) => name.startsWith(".snapshot"))!;
    const snapshot = await readFile(join(migrations, file), "utf8");
    const earlier = snapshot.replace(/"collation": "utf8mb4_0900_bin"/gu, '"collation": null');
    expect(earlier).not.toBe(snapshot);
    await writeFile(join(migrations, file), earlier);
    const pending = await cli(root, "check");
    expect(pending.code).not.toBe(0);
    expect(pending.output).toContain("RELKIT_DB_MIGRATION_PENDING");
    expect(pending.output).toContain(
      "needs an exact comparison of the columns alerts_memberships.user_id, alerts_memberships.group_name",
    );
  }, 120_000);
