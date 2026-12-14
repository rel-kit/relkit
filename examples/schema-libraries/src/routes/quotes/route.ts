/** Maps POST requests to `orders.quoteOrder`. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "orders.quoteOrder",
});
