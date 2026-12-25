/** Lists the signed-in user's inbox, newest first. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "notifications.listInbox", client: { operation: "query" } },
});
