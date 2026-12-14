/** POST /orders creates an order and answers 201. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: { target: "orders.createOrder", successStatus: 201 },
});
