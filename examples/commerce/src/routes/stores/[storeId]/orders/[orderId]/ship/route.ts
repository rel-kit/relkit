/** Maps POST to shipping one of the store's paid orders. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: { target: "orders.shipOrder", client: { operation: "mutation" } },
});
