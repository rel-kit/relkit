import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const shipOrder = defineFunction({
  input: s.object({ orderId: s.string(), userId: s.string() }),
  output: s.object({ shipped: s.boolean() }),
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ orderId, userId }, context) => {
    const input = { orderId, carrier: "DHL" };
    const { channels } = await context.notifications.orders.orderShipped.send({
      to: userId,
      input,
    });
    return { shipped: channels.inbox === "stored" };
  },
});
