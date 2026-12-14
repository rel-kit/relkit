import { defineEventFunction } from "relkit/events";

export const orderConfirmation = defineEventFunction({
  id: "confirmation",
  event: "orders.created",
  handler: async (order, context) => {
    context.log.info("order.confirmation.requested", { orderId: order.orderId });
  },
});
