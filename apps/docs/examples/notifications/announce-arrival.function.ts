/** Tells a buyer that the driver is near. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const announceArrival = defineFunction({
  input: z.object({ orderId: z.string(), buyerId: z.string(), minutes: z.number() }),
  output: z.object({ notificationId: z.string() }),
  dependencies: { notifications: ["orders.orderArriving"] },
  handler: async ({ orderId, buyerId, minutes }, context) => {
    const { id } = await context.notifications.orders.orderArriving.send({
      to: buyerId,
      input: { orderId, minutes },
    });
    return { notificationId: id };
  },
});
