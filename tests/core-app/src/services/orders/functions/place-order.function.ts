/** Publishes the placed event of an order. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import orderPlaced from "../events/order-placed.event.js";

export default defineFunction({
  id: "orders.place",
  input: z.object({ orderId: z.string().min(1) }),
  output: z.object({ accepted: z.literal(true) }),
  dependencies: { events: { orderPlaced } },
  handler: async ({ orderId }, context) => {
    await context.events.orderPlaced.publish({ orderId });
    return { accepted: true as const };
  },
});
