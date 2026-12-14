/** Maps the HTTP endpoint to its owning service's public member. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: { target: "orders.createOrder", successStatus: 201 },
});
