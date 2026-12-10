/**
 * Maps order HTTP operations to public service members with the existing request
 * and rate-limit policies. The rate-limit reference addresses the declared cache
 * by its stable identity without importing a private service implementation.
 */
// #region service-routes
import { defineServiceRoutes, http } from "relkit/routes";
// #endregion service-routes
import { z } from "zod";
// #region service-routes
import orders from "../../services/orders/service.js";
// #endregion service-routes

// #region service-routes
export default defineServiceRoutes(orders, {
  GET: "searchOrders",
  // #endregion service-routes
  // #region rate-limit
  // #region service-routes
  // #region request-mapping
  // #region success-response
  POST: {
    member: "createOrder",
    // #endregion service-routes
    // #endregion success-response
    // #endregion rate-limit
    request: http.input({
      orderId: http.header("idempotency-key"),
      customerEmail: http.header("x-customer-email"),
      sku: http.body("sku"),
      quantity: http.body("quantity"),
    }),
    // #endregion request-mapping
    // #region rate-limit
    rateLimit: {
      limit: 20,
      windowMs: 60_000,
      key: http.header("x-customer-email"),
      store: {
        ref: { kind: "cache", id: "orders.rate-limits" },
        key: z.string(),
        value: z.number().int().nonnegative(),
      },
    },
    // #endregion rate-limit
    // #region service-routes
    // #region success-response
    successStatus: 201,
    // #endregion service-routes
    response: (order) => ({ headers: { location: `/orders/${order.orderId}` } }),
    // #endregion success-response
    // #region rate-limit
    // #region service-routes
    // #region request-mapping
    // #region success-response
  },
  // #endregion service-routes
  // #endregion request-mapping
  // #endregion success-response
  // #endregion rate-limit
  // #region service-routes
});
// #endregion service-routes
