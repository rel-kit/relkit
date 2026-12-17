import { defineMiddleware } from "relkit/routes";
import { s } from "relkit/schema";

export const track = defineMiddleware({
  provides: s.object({ tenantId: s.string() }),
  dependencies: { functions: ["posthog.capture"] },
  handler: async (context, next, relkit) => {
    await relkit.functions.posthog.capture({ path: context.req.path });
    await relkit.provide({ tenantId: context.req.header("x-tenant") ?? "none" });
    await next();
  },
});
