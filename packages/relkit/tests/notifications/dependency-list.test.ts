/**
 * `dependencies.notifications` when a handler is defined: functions, tasks and middleware take a list
 * of names, and a task and middleware refuse the earlier map of descriptors.
 */
import { describe, expect, it } from "vitest";
import { defineFunction } from "../../src/functions/index.js";
import { defineTask } from "../../src/jobs/index.js";
import { defineNotification } from "../../src/notifications/index.js";
import { declaredClientList } from "../../src/routes/declared-clients.js";
import { s } from "../../src/schema/index.js";

const list = { notifications: ["orders.orderShipped"] };
const orderShipped = defineNotification({
  id: "orders.orderShipped",
  input: s.object({}),
  content: () => ({ title: "Shipped" }),
});
const map = { notifications: { orderShipped } };

const makers = {
  function: (dependencies: unknown) =>
    defineFunction({
      id: "orders.ship",
      input: s.object({}),
      output: s.object({}),
      dependencies: dependencies as never,
      handler: () => ({}),
    }).dependencies,
  task: (dependencies: unknown) =>
    defineTask({
      id: "orders.ship",
      version: "1",
      input: s.object({}),
      output: s.object({}),
      dependencies: dependencies as never,
      handler: async () => ({}),
    }).dependencies,
  middleware: declaredClientList,
};

describe("notifications of a handler", () => {
  it.each(Object.entries(makers))("are listed by name in a %s", (_kind, make) => {
    expect(make(list)).toEqual(list);
  });

  it.each(["task", "middleware"] as const)("are not a map of descriptors in a %s", (kind) => {
    expect(() => makers[kind](map)).toThrow(/list/u);
  });
});
