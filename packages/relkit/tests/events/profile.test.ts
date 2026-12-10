import { expect, test } from "vitest";
import { s } from "../../src/schema/index.js";
import { defineEvent } from "../../src/events/index.js";

test("keeps the entry an event names with connection", () => {
  expect(
    defineEvent({ id: "orders.created", input: s.object({}), connection: "durable" }).profile,
  ).toBe("durable");
  expect(() =>
    defineEvent({ id: "orders.created", input: s.object({}), connection: "not valid" }),
  ).toThrow();
  expect(() =>
    defineEvent({ id: "orders.created", input: s.object({}), profile: "durable" } as never),
  ).toThrow('"profile" is not a defineEvent option. Use connection.');
});
