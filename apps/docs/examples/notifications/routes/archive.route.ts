/** Takes notifications out of the inbox, for src/routes/notifications/archive/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  POST: "notifications.archive",
});
// #endregion routes
