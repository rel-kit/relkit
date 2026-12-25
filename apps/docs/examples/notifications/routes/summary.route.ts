/** The badge counts and the live channel's name, for src/routes/notifications/summary/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  GET: { target: "notifications.getSummary", client: { operation: "query" } },
});
// #endregion routes
