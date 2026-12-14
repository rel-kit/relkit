import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "orders.streamReport", stream: { format: "sse" } },
});
