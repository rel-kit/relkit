/** Requires a signed-in session before reading an order. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "orders.getOrder", auth: "required" },
});
