/** Asks the orders service whether a request may reach /orders; a denial returns 401. */
import { defineMiddleware } from "relkit/routes";

export const orderAuth = defineMiddleware("/orders/*", {
  dependencies: { functions: ["orders.authorizeOrder"] },
  handler: async (context, next, relkit) => {
    const result = await relkit.functions.orders.authorizeOrder({
      authorization: context.req.header("authorization") ?? "",
    });
    if (!result.allowed) return context.json({ error: "unauthorized" }, 401);
    await next();
  },
});
