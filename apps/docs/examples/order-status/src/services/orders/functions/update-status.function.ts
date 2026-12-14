/** Records an order's new status and publishes it on the order's channel partition. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const updateStatus = defineFunction({
  input: z.object({
    orderId: z.string().min(1),
    status: z.enum(["received", "packed", "shipped"]),
  }),
  output: z.object({ orderId: z.string(), status: z.string(), eventId: z.string() }),
  dependencies: { channels: ["orders.status"] },
  handler: async ({ orderId, status }, context) => {
    const published = await context.channels.orders.status.trigger({ orderId }, "statusChanged", {
      orderId,
      status,
    });
    return { orderId, status, eventId: published.eventId };
  },
});
