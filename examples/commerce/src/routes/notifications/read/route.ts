/** Marks notifications as read, by ID or all of them. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "notifications.markRead",
});
