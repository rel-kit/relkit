/** Tells two users about one event. A redelivered event tells nobody twice. */
import { defineEventFunction } from "relkit/events";

export const tellBuyerAndSeller = defineEventFunction({
  event: "orders.orderLeft",
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ orderId, buyerId, sellerId, carrier }, context) => {
    // #region send-list
    const receipts = await context.notifications.orders.orderShipped.send({
      to: [buyerId, sellerId],
      input: { orderId, carrier },
      idempotencyKey: context.trigger.event.instanceId,
    });
    // #endregion send-list
    context.log.info("order.left.told", { users: receipts.length });
  },
});
