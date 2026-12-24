/** Marks notifications as read, for src/routes/notifications/read/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  POST: "notifications.markRead",
});
// #endregion routes
