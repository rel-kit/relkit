import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "alerts.listInbox", client: { operation: "query" } },
});
