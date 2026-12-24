/** Takes a wrong notification back. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const cancelArrival = defineFunction({
  input: z.object({ notificationId: z.string() }),
  output: z.object({ alreadySent: z.number() }),
  dependencies: { notifications: ["orders.orderArriving"] },
  handler: async ({ notificationId }, context) => {
    // #region cancel
    const { inbox, push } = await context.notifications.orders.orderArriving.cancel(notificationId);
    // #endregion cancel
    context.log.info("arrival.cancelled", { inbox, ...push });
    return { alreadySent: push.sent };
  },
});
