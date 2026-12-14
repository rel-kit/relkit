/** Reads the tenant header and provides it to the routes under `/orders`. */
import { defineMiddleware } from "relkit/routes";
import { z } from "zod";

export const tenant = defineMiddleware("/orders/*", {
  provides: z.object({ tenantId: z.string().min(1) }),
  handler: async (context, next, relkit) => {
    const tenantId = context.req.header("x-tenant");
    if (tenantId !== undefined) await relkit.provide({ tenantId });
    await next();
  },
});
