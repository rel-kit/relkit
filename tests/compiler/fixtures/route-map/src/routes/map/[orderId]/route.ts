import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
  DELETE: { target: "orders.deleteOrder", successStatus: 202 },
  POST: { handler: () => new Response("ok") },
});
