/** Serves an order's plain-text receipt from a raw handler that lists the function it calls. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: {
    dependencies: { functions: ["orders.getOrder"] },
    handler: async (request, relkit) => {
      const orderId = new URL(request.url).pathname.split("/")[2] ?? "";
      const order = await relkit.functions.orders.getOrder({ orderId });
      return new Response(`Order ${order.orderId}: ${order.status}`);
    },
  },
});
