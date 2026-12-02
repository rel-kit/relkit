/** Consumes the order event and records the order. */
import { defineEventFunction } from "relkit/events";
import seen from "../cache/notifications.cache.js";

export default defineEventFunction({
  id: "notifications.order-placed",
  event: "orders.placed",
  dependencies: { cache: { seen } },
  handler: async ({ orderId }, context) => {
    await context.cache.seen.set({ orderId }, { orderId });
  },
});
