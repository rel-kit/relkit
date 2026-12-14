/** Maps order search GET requests to the service member's inferred optional status query. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ GET: "orders.searchOrders" });
