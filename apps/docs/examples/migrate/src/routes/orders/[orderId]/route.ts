/** GET /orders/:orderId reads the path parameter into the function's input. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
});
