/** Middleware the stand-in `orders` service owns (design D16), named in `Relkit.Names.Middleware`. */
import { defineMiddleware } from "relkit/routes";
import { s } from "relkit/schema";

// Owned middleware reaches a function its service does not list, and is typed by it.
export const tenant = defineMiddleware({
  provides: s.object({ tenantId: s.string() }),
  dependencies: { functions: ["orders.recalculate"] },
  handler: async (context, next, relkit) => {
    const total: number = await relkit.functions.orders.recalculate({});
    // @ts-expect-error the output comes from the function's schema
    const wrong: string = await relkit.functions.orders.recalculate({});
    // @ts-expect-error a function that is not declared is not on the argument
    void [relkit.functions.billing, wrong];
    await relkit.provide({ tenantId: context.req.header("x-tenant") ?? String(total) });
    await next();
  },
});

// A handler alone; it provides nothing.
export const audit = defineMiddleware({ handler: async (_context, next) => next() });
