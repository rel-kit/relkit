/** Services as lists (design D7): names instead of maps, and never both in one call. */
import { describe, expect, test } from "vitest";
import { defineFunction } from "../../src/functions/index.js";
import { s } from "../../src/schema/index.js";
import { defineService, isServiceDescriptor } from "../../src/services/index.js";

describe("defineService with lists", () => {
  test("carries the lists and exposes no members", () => {
    const orders = defineService({
      id: "orders",
      functions: ["orders.createOrder", "orders.getOrder"],
      tasks: ["orders.exportOrders"],
      jobs: ["orders.exportOrders"],
    });
    expect(orders).toMatchObject({
      kind: "service",
      id: "orders",
      functions: ["orders.createOrder", "orders.getOrder"],
      tasks: ["orders.exportOrders"],
      jobs: ["orders.exportOrders"],
    });
    expect(Object.isFrozen(orders.functions)).toBe(true);
    expect(isServiceDescriptor(orders)).toBe(true);
  });

  test("refuses lists and maps in one call", () => {
    const lookup = defineFunction({ input: s.string(), output: s.string(), handler: (id) => id });
    expect(() =>
      // @ts-expect-error one call uses lists or maps, not both
      defineService({ functions: ["orders.createOrder"], events: {}, tasks: { lookup } }),
    ).toThrow("A service lists its members or maps them, not both");
  });

  test("refuses an entry that is not a name", () => {
    expect(() => defineService({ functions: ["createOrder"] })).toThrow(
      'Service functions lists "createOrder", which is not a name such as "orders.createOrder".',
    );
  });

  test("carries the middleware the service owns, by name (Labs)", () => {
    const posthog = defineService({
      id: "posthog",
      functions: ["posthog.capture"],
      middleware: ["posthog.track"],
    });
    expect(posthog.middleware).toEqual(["posthog.track"]);
    expect(Object.isFrozen(posthog.middleware)).toBe(true);
    expect(isServiceDescriptor(posthog)).toBe(true);
    expect(() => defineService({ middleware: ["track"] })).toThrow(
      'Service middleware lists "track"',
    );
  });
});
