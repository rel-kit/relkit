/** Tells a buyer that the order left, with fields of OneSignal's own request. */
import { defineNotification } from "relkit/notifications";
import { z } from "zod";

export const orderShipped = defineNotification({
  input: z.object({ orderId: z.string() }),
  content: ({ orderId }) => ({ title: "Your order left", url: `/orders/${orderId}` }),
  // #region provider
  channels: {
    push: {
      provider: ({ orderId }) => ({
        ios_badgeType: "Increase",
        ios_badgeCount: 1,
        thread_id: orderId,
        web_buttons: [{ id: "track", text: "Track", url: `https://shop.example/track/${orderId}` }],
      }),
    },
  },
  // #endregion provider
});
