/** Ships an order and tells its buyer. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

// #region send
export const shipOrder = defineFunction({
  input: z.object({ orderId: z.string(), buyerId: z.string(), carrier: z.string() }),
  output: z.object({ notificationId: z.string() }),
  dependencies: { notifications: ["orders.orderShipped"] },
  handler: async ({ orderId, buyerId, carrier }, context) => {
    const receipt = await context.notifications.orders.orderShipped.send({
      to: buyerId,
      input: { orderId, carrier },
      idempotencyKey: `shipped/${orderId}`,
    });
    return { notificationId: receipt.id };
  },
});
// #endregion send
