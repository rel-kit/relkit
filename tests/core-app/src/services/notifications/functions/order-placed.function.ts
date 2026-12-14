/** Consumes the order event and records the order. */
import { defineEventFunction } from "relkit/events";

export const orderPlaced = defineEventFunction({
  id: "notifications.order-placed",
  event: "orders.placed",
  dependencies: { cache: ["notifications.seen"] },
  handler: async ({ orderId }, context) => {
    await context.cache.notifications.seen.set({ orderId }, { orderId });
  },
});
