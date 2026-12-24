/** Registers the caller's device, for src/routes/notifications/devices/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  POST: "notifications.registerDevice",
});
// #endregion routes
