import { defineMiddleware } from "relkit/routes";

/** Middleware without a path outside a service's middleware/ folder. */
export const track = defineMiddleware({
  handler: async (_context, next) => {
    await next();
  },
});
