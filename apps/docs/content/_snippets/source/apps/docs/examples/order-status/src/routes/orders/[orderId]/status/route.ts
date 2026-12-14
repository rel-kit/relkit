/** POST /orders/:orderId/status changes an order's status and publishes it. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "orders.updateStatus",
});
