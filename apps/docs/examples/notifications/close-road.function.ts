/** Sends one push to a group, and one to an audience the provider holds. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const closeRoad = defineFunction({
  input: z.object({ road: z.string(), depot: z.string() }),
  output: z.object({ notificationId: z.string() }),
  dependencies: { notifications: ["orders.roadClosed"] },
  handler: async ({ road, depot }, context) => {
    // #region send-provider
    await context.notifications.orders.roadClosed.send({
      to: { provider: { segment: "all-drivers" } },
      input: { road },
    });
    // #endregion send-provider
    // #region send-group
    const receipt = await context.notifications.orders.roadClosed.send({
      to: { group: `depot-${depot}` },
      input: { road },
      idempotencyKey: `closed/${road}`,
    });
    // #endregion send-group
    return { notificationId: receipt.id };
  },
});
