/** Requires a signed-in session before creating an order. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: { target: "orders.createOrder", successStatus: 201, auth: "required" },
});
