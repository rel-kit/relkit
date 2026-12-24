/** A cursor of the inbox comes from a caller, so what it holds must be a time each database takes. */
import { expect, test } from "vitest";
import { validate } from "../../src/schema/index.js";
import { afterCursor, cursorOf, cursorSchema } from "../../src/notifications/service/cursor.js";

const ID = "01977b1e-6f0e-7c5a-9d53-5b1c5f5c9e11";

test("the cursor of a row gives the filter after that row", async () => {
  const createdAt = new Date("2026-12-24T10:00:00.123Z");
  const cursor = cursorOf({ createdAt, id: ID });
  expect(await validate(cursorSchema, cursor)).toMatchObject({ value: cursor });
  expect(afterCursor(cursor)).toEqual({
    $or: [{ createdAt: { $lt: createdAt } }, { createdAt, id: { $lt: ID } }],
  });
});

test.each([
  `${Date.UTC(9999, 0)}.${ID}`,
  `${"9".repeat(15)}.${ID}`,
  `${"9".repeat(16)}.${ID}`,
  `-1.${ID}`,
  "0.1",
  "",
])("%s is refused", async (cursor) => {
  expect((await validate(cursorSchema, cursor)).issues).toBeDefined();
});
