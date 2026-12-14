/** Maps POST to placing an order in the store named by the path. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: { target: "sales.placeOrder", client: { operation: "mutation" } },
});
