/** Sends an order's status changes to signed-in clients; the guard asks the orders service. */
import { defineChannel } from "relkit/realtime";
import { z } from "zod";

export const status = defineChannel({
  params: z.object({ orderId: z.string() }),
  events: { changed: z.object({ status: z.string() }) },
  // #region guard
  dependencies: { functions: ["orders.getOrder"] },
  client: {
    authorize: async ({ orderId }, context) => {
      const session = await context.auth.getSession();
      if (session === null) return false;
      const order = await context.functions.orders.getOrder({ orderId });
      return order.status !== "cancelled";
    },
  },
  // #endregion guard
});
