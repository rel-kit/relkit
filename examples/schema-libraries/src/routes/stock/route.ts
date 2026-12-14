/** Maps POST requests to `orders.checkStock`. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "orders.checkStock",
});
