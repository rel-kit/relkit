import { expect, test } from "vitest";
import { z } from "../../src/schema/index.js";
import { defineEvent } from "../../src/events/index.js";

test("keeps the entry an event names with connection", () => {
  expect(
    defineEvent({ id: "orders.created", input: z.object({}), connection: "durable" }).profile,
  ).toBe("durable");
  expect(() =>
    defineEvent({ id: "orders.created", input: z.object({}), connection: "not valid" }),
  ).toThrow();
  expect(() =>
    defineEvent({ id: "orders.created", input: z.object({}), profile: "durable" } as never),
  ).toThrow('"profile" is not a defineEvent option. Use connection.');
});
