import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";

export const orderShipped = defineNotification({
  input: s.object({ orderId: s.string(), carrier: s.string() }),
  content: ({ orderId, carrier }) => ({
    title: "Your order is on its way",
    body: `Order ${orderId} left with ${carrier}.`,
  }),
  channels: { push: { after: "2 minutes", unless: "seen" } },
  preference: "required",
  sensitiveFields: ["carrier"],
  examples: {
    shipped: { orderId: "ord_1042", carrier: "DHL" },
    collected: { orderId: "ord_1043", carrier: "none" },
  },
});
