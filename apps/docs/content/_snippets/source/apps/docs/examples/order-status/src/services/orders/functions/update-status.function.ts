/** Records an order's new status and publishes it on the order's channel partition. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import orderStatus from "../channels/order-status.channel.js";

const updateStatus = defineFunction({
  input: z.object({
    orderId: z.string().min(1),
    status: z.enum(["received", "packed", "shipped"]),
  }),
  output: z.object({ orderId: z.string(), status: z.string(), eventId: z.string() }),
  dependencies: { channels: { orderStatus } },
  handler: async ({ orderId, status }, context) => {
    const published = await context.channels.orderStatus.trigger({ orderId }, "status.changed", {
      orderId,
      status,
    });
    return { orderId, status, eventId: published.eventId };
  },
});

export default updateStatus;
