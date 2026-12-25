/** Tells a customer that their order left. The push waits, and is skipped when they saw it in the inbox. */
import { defineNotification } from "relkit/notifications";
import { z } from "zod";

export const orderShipped = defineNotification({
  title: "Order shipped",
  description: "When your order leaves the warehouse.",
  input: z.object({ orderId: z.number(), carrier: z.string() }),
  content: ({ orderId, carrier }) => ({
    title: "Your order is on its way",
    body: `Order ${orderId} left with ${carrier}.`,
    url: `/orders/${orderId}`,
  }),
  channels: { push: { after: "1 minute", unless: "seen" } },
  // Named inputs for the Inspector and for `relkit check`; the first one loads by default.
  examples: { dhl: { orderId: 1042, carrier: "DHL" } },
});
