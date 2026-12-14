/** Accepts an order, whose event the notifications service consumes. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: "orders.place",
});
