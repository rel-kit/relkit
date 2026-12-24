/** The user's choices, for src/routes/notifications/preferences/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  GET: { target: "notifications.getPreferences", client: { operation: "query" } },
  PUT: "notifications.setPreference",
});
// #endregion routes
