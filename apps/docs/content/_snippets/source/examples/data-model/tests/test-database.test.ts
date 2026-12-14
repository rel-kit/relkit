/** Opens the example's database service on a fresh embedded Postgres, as the "Test database code" page shows. */
import { afterAll, expect, test } from "vitest";
import { createTestDatabase } from "@relkit/testing";
import { database } from "@app/services/database/service.js";

const db = await createTestDatabase(database, { kind: "postgres" });
afterAll(() => db.close());

test("inserts a user", async () => {
  const user = await db.context.users.insert({ data: { email: "a@example.com" } });
  expect(await db.context.users.findOne({ where: { id: user.id } })).toMatchObject({
    active: true,
  });
});
