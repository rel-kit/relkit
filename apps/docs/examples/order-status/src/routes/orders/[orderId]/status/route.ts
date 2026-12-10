/** POST /orders/:orderId/status changes an order's status and publishes it. */
import { defineServiceRoutes } from "relkit/routes";
import orders from "../../../../services/orders/service.js";

export default defineServiceRoutes(orders, {
  POST: "updateStatus",
});
