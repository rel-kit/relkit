/** Publishes the placed event of an order. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const place = defineFunction({
  id: "place",
  input: z.object({ orderId: z.string().min(1) }),
  output: z.object({ accepted: z.literal(true) }),
  dependencies: { events: ["orders.placed"] },
  handler: async ({ orderId }, context) => {
    await context.events.orders.placed.publish({ orderId });
    return { accepted: true as const };
  },
});
