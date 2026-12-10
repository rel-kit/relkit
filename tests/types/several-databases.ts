/** Checks that a function declaring two database services reaches each through `ctx.databases`
 * with that service's own repositories, and that the default service's context is the type the
 * generated registry gives `ctx.database`.
 */
import { defineDatabase, defineEntity, type Database } from "relkit/database";
import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";

const Order = defineEntity("Order", (t) => ({ id: t.string().primary(), totalCents: t.integer() }));
const PageView = defineEntity("PageView", (t) => ({ id: t.string().primary(), path: t.string() }));

const main = defineDatabase({
  id: "types.several.main",
  default: true,
  entities: { orders: Order },
});
const analytics = defineDatabase({
  id: "types.several.analytics",
  connection: "analytics",
  entities: { pageViews: PageView },
});

// @ts-expect-error default is a boolean
defineDatabase({ default: "yes", entities: { orders: Order } });

defineFunction({
  id: "types.several.record-order",
  input: z.object({ orderId: z.string() }),
  output: z.object({ ok: z.boolean() }),
  dependencies: { databases: { main, analytics } },
  handler: async ({ orderId }, ctx) => {
    await ctx.databases.main.orders.insert({ data: { id: orderId, totalCents: 100 } });
    await ctx.databases.analytics.pageViews.insert({ data: { id: orderId, path: "/orders" } });
    // @ts-expect-error the analytics service has no orders repository
    await ctx.databases.analytics.orders.findMany();
    // @ts-expect-error the main service has no page views repository
    await ctx.databases.main.pageViews.findMany();
    // @ts-expect-error only declared databases are available
    await ctx.databases.billing.invoices.findMany();
    // The generated registry types ctx.database as the default service's context.
    const database: Database<typeof main> = ctx.databases.main;
    void database;
    return { ok: true };
  },
});
