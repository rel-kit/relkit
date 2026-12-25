/** Marks every notification as seen, when the user opens the inbox. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "notifications.markSeen",
});
