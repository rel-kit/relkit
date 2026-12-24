/** Removes a device, for src/routes/notifications/devices/[installationId]/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  DELETE: "notifications.unregisterDevice",
});
// #endregion routes
