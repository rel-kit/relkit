/** Maps GET to the store's sales by status, read from the `StoreSales` view. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "sales.storeSales", client: { operation: "query" } },
});
