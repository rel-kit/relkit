/** The list form of `dependencies` (design D3) against the stand-in registry. */
import { defineEventFunction } from "relkit/events";
import { defineFunction } from "relkit/functions";
import { defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { prices } from "./descriptors.js";

// Each kind, nested by service and name.
defineFunction({
  input: s.object({ orderId: s.string(), sku: s.string() }),
  output: s.object({ total: s.number() }),
  dependencies: {
    functions: ["orders.getOrder", "billing.charge"],
    cache: ["orders.prices"],
    channels: ["orders.orderUpdates"],
    events: ["orders.orderPlaced"],
    tasks: ["orders.exportOrders"],
    jobs: ["orders.exportOrders"],
    constants: ["orders.limits"],
    prompts: ["orders.greeting"],
    databases: ["database", "analytics"],
  },
  timeoutMs: 10_000,
  handler: async ({ orderId, sku }, context) => {
    const unit: number = await context.cache.orders.prices.getOrSet({ sku }, async () => 100);
    const order = await context.functions.orders.getOrder({ orderId });
    const receipt: string = await context.functions.billing.charge(orderId);
    await context.channels.orders.orderUpdates.trigger({ orderId }, "status.changed", {
      status: "paid",
    });
    await context.events.orders.orderPlaced.publish({ orderId });
    await context.tasks.orders.exportOrders.trigger({ since: "2026" });
    await context.jobs.orders.exportOrders.trigger({ since: "2026" });
    const max: number = context.constants.orders.limits.maxItems;
    const text: string = context.prompts.orders.greeting;
    void context.database;
    void context.databases.analytics;
    void [receipt, max, text, context.auth, context.env, context.log, context.trace];
    void [context.time, context.signal, context.invocation];
    // @ts-expect-error a cache that is not declared is not on the context
    void context.cache.orders.rateLimits;
    // @ts-expect-error the key type comes from the cache
    await context.cache.orders.prices.get("sku");
    // @ts-expect-error the default database is not under `databases`
    void context.databases.database;
    return { total: unit + order.total };
  },
});

// Nothing ambient but auth, env, log, trace, time, signal and invocation.
defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: { functions: ["orders.getOrder"] },
  handler: async (_input, context) => {
    // @ts-expect-error no default database unless `databases` lists "database"
    void context.database;
    // @ts-expect-error constants are declared by name in the list form
    void context.constants.orders;
    // @ts-expect-error an undeclared function is not on the context
    void context.functions.billing;
    return {};
  },
});

// A wrong name is one error, on the string; the handler is not reported again.
defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: {
    // @ts-expect-error a name that is not registered
    cache: ["orders.pricez"],
  },
  handler: async (_input, context) => {
    void context.cache;
    return {};
  },
});

// The map form compiles unchanged, with local names and its ambient values.
defineFunction({
  input: s.object({ sku: s.string() }),
  output: s.object({ cents: s.number().nullable() }),
  dependencies: { cache: { prices } },
  handler: async ({ sku }, context) => {
    void context.database;
    void context.constants;
    return { cents: (await context.cache.prices.get({ sku })) ?? null };
  },
});

// Tasks and event functions take the same lists.
defineTask({
  id: "orders.reindex",
  version: "1",
  input: s.object({}),
  output: s.number(),
  dependencies: { cache: ["orders.prices"] },
  handler: async (_input, context) => (await context.cache.orders.prices.get({ sku: "a" })) ?? 0,
});
defineEventFunction({
  id: "orders.on-placed",
  event: "orders.placed",
  dependencies: { functions: ["orders.getOrder"] },
  handler: async (_payload, context) => {
    await context.functions.orders.getOrder({ orderId: "o-1" });
  },
});

// A whole service gives what its service lists; a service the registry does not list gives all of it.
defineFunction({
  input: s.object({}),
  output: s.number(),
  dependencies: { functions: ["orders", "billing"], cache: ["orders"] },
  handler: async (_, context) => {
    await context.functions.orders.getOrder({ orderId: "o-1" });
    await context.functions.orders.createOrder({ sku: "s" });
    await context.functions.billing.charge("o-1");
    void context.cache.orders.prices;
    void context.cache.orders.rateLimits;
    // @ts-expect-error `orders` does not list `recalculate`: it is internal
    void context.functions.orders.recalculate;
    return 0;
  },
});

// An internal member is named one by one, as a function of its own service does.
defineFunction({
  input: s.object({}),
  output: s.number(),
  dependencies: { functions: ["orders.recalculate"] },
  handler: (_, context) => context.functions.orders.recalculate({}),
});

defineFunction({
  input: s.object({}),
  output: s.number(),
  // @ts-expect-error `shipping` is no service of the registry
  dependencies: { functions: ["shipping"] },
  handler: () => 0,
});
