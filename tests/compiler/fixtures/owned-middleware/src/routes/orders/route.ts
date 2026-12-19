import { defineRoutes, http } from "relkit/routes";
import { analytics } from "../middleware/analytics.middleware.js";

export const routes = defineRoutes({
  GET: {
    target: "posthog.getTenant",
    request: http.input({ tenantId: http.from(analytics, "tenantId") }),
  },
});
