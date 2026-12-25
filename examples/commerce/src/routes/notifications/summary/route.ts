/** Counts what is unseen and unread, and names the channel that tells an open page of changes. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "notifications.getSummary", client: { operation: "query" } },
});
