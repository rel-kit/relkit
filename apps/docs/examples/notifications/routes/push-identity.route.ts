/** Proves to a push provider who the caller is, for src/routes/notifications/push-identity/route.ts. */
import { defineRoutes } from "relkit/routes";

// #region routes
export const routes = defineRoutes({
  POST: "notifications.getPushIdentity",
});
// #endregion routes
