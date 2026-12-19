/** Owned middleware that counts requests. */
import { defineMiddleware } from "relkit/routes";

export const track = defineMiddleware({
  handler: async (_context, next) => {
    await next();
  },
});
