/** Maps order methods to service members, normalizing GET identifiers and preserving the deletion 202 response. */
import { defineRoutes, http } from "relkit/routes";

export const routes = defineRoutes({
  GET: {
    target: "orders.getOrder",
    request: http.input({
      orderId: http.transform("orders.normalizeId", http.path("orderId")),
    }),
  },
  HEAD: "orders.getOrder",
  PUT: "orders.updateOrder",
  PATCH: "orders.updateOrder",
  DELETE: { target: "orders.deleteOrder", successStatus: 202 },
  OPTIONS: "orders.getOrder",
});
