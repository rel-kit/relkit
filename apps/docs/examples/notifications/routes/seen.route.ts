/** Marks the whole inbox as seen, for src/routes/notifications/seen/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  POST: "notifications.markSeen",
});
// #endregion routes
