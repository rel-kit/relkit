/** Tells a buyer that the order left, with fields of FCM's own message. */
import { defineNotification } from "relkit/notifications";
import { z } from "zod";

export const orderShipped = defineNotification({
  input: z.object({ orderId: z.string() }),
  content: ({ orderId }) => ({ title: "Your order left", url: `/orders/${orderId}` }),
  // #region provider
  channels: {
    push: {
      collapseKey: ({ orderId }) => `order-${orderId}`,
      provider: {
        android: { notification: { channel_id: "orders", sound: "default" } },
        apns: { payload: { aps: { sound: "default", badge: 1 } } },
        webpush: { notification: { icon: "/icons/order.png" } },
      },
    },
  },
  // #endregion provider
});
