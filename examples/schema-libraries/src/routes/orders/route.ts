/** Maps POST requests to `orders.placeOrder`. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "orders.placeOrder",
});
