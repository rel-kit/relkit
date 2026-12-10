/** Checks that a declared function dependency without an authored `id` still runs once an
 * application has bound its identity, as happens when a test file creates the application
 * before another one invokes the same descriptors standalone in the same process.
 */
import { describe, expect, test } from "vitest";
import { defineFunction } from "../../src/app/index.js";
import { invokeFunction } from "../../src/engine/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";

describe("direct child target with a bound identity", () => {
  test("calls a dependency whose authored id is unbound but whose identity is bound", async () => {
    const priceOrder = defineFunction({
      input: s.object({ quantity: s.number() }),
      output: s.object({ totalCents: s.number() }),
      handler: ({ quantity }) => ({ totalCents: quantity * 100 }),
    });
    const createOrder = defineFunction({
      input: s.object({ quantity: s.number() }),
      output: s.object({ totalCents: s.number() }),
      dependencies: { functions: { priceOrder } },
      handler: async ({ quantity }, context) => context.functions.priceOrder({ quantity }),
    });
    expect(priceOrder.id.startsWith("unbound.")).toBe(true);
    bindDescriptorIdentity(priceOrder, "orders.price-order");
    bindDescriptorIdentity(createOrder, "orders.create-order");

    await expect(invokeFunction(createOrder as never, { quantity: 3 })).resolves.toEqual({
      totalCents: 300,
    });
  });

  test("records the child under its bound identity", async () => {
    const priceOrder = defineFunction({
      input: s.object({ quantity: s.number() }),
      output: s.object({ totalCents: s.number() }),
      handler: ({ quantity }) => ({ totalCents: quantity * 100 }),
    });
    const createOrder = defineFunction({
      input: s.object({ quantity: s.number() }),
      output: s.object({ totalCents: s.number() }),
      dependencies: { functions: { priceOrder } },
      handler: async ({ quantity }, context) => context.functions.priceOrder({ quantity }),
    });
    bindDescriptorIdentity(priceOrder, "orders.price-order");
    const started: string[] = [];

    await invokeFunction(
      createOrder as never,
      { quantity: 1 },
      { hooks: { onInvocationStart: (record) => void started.push(record.functionId) } },
    );

    expect(started).toContain("orders.price-order");
  });
});
