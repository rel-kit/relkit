/** Maps GET to the store's revenue per customer, a query builder report. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: { target: "sales.customerRevenue", client: { operation: "query" } },
});
