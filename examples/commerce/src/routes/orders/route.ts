/**
 * Maps order HTTP operations to public service members with the existing request
 * and rate-limit policies. The rate-limit reference addresses the declared cache
 * by its stable identity without importing a private service implementation.
 */
import { defineServiceRoutes, http } from "relkit/routes";
import { z } from "zod";
import orders from "../../services/orders/service.js";

export default defineServiceRoutes(orders, {
  GET: "searchOrders",
  // #region rate-limit
  POST: {
    member: "createOrder",
    // #endregion rate-limit
    request: http.input({
      orderId: http.header("idempotency-key"),
      customerEmail: http.header("x-customer-email"),
      sku: http.body("sku"),
      quantity: http.body("quantity"),
    }),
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
    successStatus: 201,
    response: (order) => ({ headers: { location: `/orders/${order.orderId}` } }),
    // #region rate-limit
  },
  // #endregion rate-limit
});
