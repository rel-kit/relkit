import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const placeOrder = defineFunction({
  input: s.object({ orderId: s.string(), quantity: s.number().int().positive() }),
  output: s.object({ orderId: s.string(), totalCents: s.number() }),
  dependencies: {
    events: ["orders.placed"],
    functions: ["orders.priceOrder"],
    channels: ["orders.updates"],
  },
  handler: async ({ orderId, quantity }, context) => {
    const { totalCents } = await context.functions.orders.priceOrder({ quantity });
    await context.events.orders.placed.publish({ orderId });
    await context.channels.orders.updates.trigger({ orderId }, "placed", { totalCents });
    return { orderId, totalCents };
  },
});
