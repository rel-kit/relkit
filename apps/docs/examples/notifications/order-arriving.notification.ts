/** Tells a buyer that the driver is near. It is pushed, unless they saw it in the inbox. */
import { defineNotification } from "relkit/notifications";
import { z } from "zod";

// #region descriptor
export const orderArriving = defineNotification({
  input: z.object({ orderId: z.string(), minutes: z.number() }),
  content: ({ orderId, minutes }) => ({
    title: "Your order is almost there",
    body: `Arrives in ${minutes} minutes.`,
    url: `/orders/${orderId}`,
  }),
  urgency: "timeSensitive",
  channels: {
    push: {
      after: "1 minute",
      unless: "seen",
      ttl: "30 minutes",
      collapseKey: ({ orderId }) => `arriving-${orderId}`,
      provider: { sound: "bell" },
    },
  },
});
// #endregion descriptor
