/** The signed-in user's inbox, for src/routes/notifications/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  GET: { target: "notifications.listInbox", client: { operation: "query" } },
});
// #endregion routes
