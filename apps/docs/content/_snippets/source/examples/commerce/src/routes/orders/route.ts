/**
 * Maps order HTTP operations to public service members with the existing request
 * and rate-limit policies. The rate-limit reference addresses the declared cache
 * by its stable identity without importing a private service implementation.
 */
import { defineRoutes, http } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.searchOrders",
  POST: {
    target: "orders.createOrder",
    request: http.input({
      orderId: http.header("idempotency-key"),
      customerEmail: http.header("x-customer-email"),
      sku: http.body("sku"),
      quantity: http.body("quantity"),
    }),
    rateLimit: {
      limit: 20,
      windowMs: 60_000,
      key: http.header("x-customer-email"),
      store: "orders.rateLimits",
    },
    successStatus: 201,
    response: (order) => ({ headers: { location: `/orders/${order.orderId}` } }),
  },
});
