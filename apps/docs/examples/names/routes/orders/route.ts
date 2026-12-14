/** Maps GET and POST /orders to the orders service's functions by name. */
// #region route-map
import { defineRoutes, http } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
  POST: {
    target: "orders.createOrder",
    successStatus: 201,
    // #endregion route-map
    // #region override
    request: http.override({ sku: http.query("sku") }),
    // #endregion override
    // #region rate-limit
    rateLimit: {
      limit: 20,
      windowMs: 60_000,
      key: http.header("x-customer-email"),
      store: "orders.rateLimits",
    },
    // #endregion rate-limit
    // #region route-map
  },
});
// #endregion route-map
