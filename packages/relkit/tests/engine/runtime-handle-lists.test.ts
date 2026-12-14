/** The handle reaches a list service's members by the word of each name (design D7). */
import { describe, expect, test } from "vitest";
import { defineFunction } from "../../src/app/index.js";
import { defineTask } from "../../src/jobs/index.js";
import { s } from "../../src/schema/index.js";
import { defineService } from "../../src/services/index.js";
import { createRuntimeHandle } from "../../src/engine/runtime-handle.js";

const priceOrder = defineFunction({
  id: "orders.price-order",
  input: s.object({ quantity: s.number() }),
  output: s.object({ totalCents: s.number() }),
  handler: async ({ quantity }) => ({ totalCents: quantity * 100 }),
});
const exportOrders = defineTask({
  id: "orders.export-orders",
  version: "1",
  input: s.object({ since: s.string() }),
  output: s.number(),
  handler: () => 0,
});

/** A handle over one service, recording calls by stored ID. */
function handle(service: unknown) {
  const calls: unknown[] = [];
  const relkit = createRuntimeHandle({
    services: { orders: service },
    invoke: async (functionId, input) => {
      calls.push([functionId, input]);
      return { totalCents: 300 };
    },
    named: {
      functions: { "orders.price-order": priceOrder },
      tasks: { "orders.export-orders": exportOrders },
    },
    sources: {
      tasks: {
        "orders.export-orders": {
          trigger: async (input: unknown) => {
            calls.push(["orders.export-orders", input]);
            return { runId: "run-1" };
          },
        },
      },
    },
  });
  return {
    relkit: relkit as never as Record<string, Record<string, Record<string, unknown>>>,
    calls,
  };
}

describe("a list service in the handle", () => {
  test("reaches members by name; the stored IDs stay the same", async () => {
    const orders = defineService({
      functions: ["orders.priceOrder"],
      tasks: ["orders.exportOrders"],
    });
    const { relkit, calls } = handle(orders);
    const price = relkit.functions!.orders!.priceOrder as (input: unknown) => Promise<unknown>;
    await expect(price({ quantity: 3 })).resolves.toEqual({ totalCents: 300 });
    const task = relkit.tasks!.orders!.exportOrders as {
      trigger(input: unknown): Promise<unknown>;
    };
    await task.trigger({ since: "2026-12-01" });
    expect(calls).toEqual([
      ["orders.price-order", { quantity: 3 }],
      ["orders.export-orders", { since: "2026-12-01" }],
    ]);
    expect(Object.keys(relkit.tasks!.orders!)).toEqual(["exportOrders"]);
  });

  test("a map service keeps its member-key paths", () => {
    const orders = defineService({
      functions: { quote: priceOrder },
      tasks: { run: exportOrders },
    });
    const { relkit } = handle(orders);
    expect(Object.keys(relkit.functions!.orders!)).toEqual(["quote"]);
    expect(Object.keys(relkit.tasks!.orders!)).toEqual(["run"]);
  });
});
