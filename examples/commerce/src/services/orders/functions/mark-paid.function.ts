/** Marks a checkout paid when the payments service reports it, and tells the order's subscribers. */
import { defineEventFunction } from "relkit/events";

export const markPaid = defineEventFunction({
  id: "markPaid",
  event: "payments.paid",
  // Commerce runs on SQLite, which keeps no durable deliveries: a `paid` lost here is not sent
  // again, and the checkout stays pending. With a durable event provider, use durable delivery.
  delivery: "ephemeral",
  dependencies: { cache: ["orders.checkouts"], channels: ["orders.updates"] },
  handler: async ({ orderId, amount }, context) => {
    const checkout = await context.cache.orders.checkouts.get(orderId);
    if (checkout === undefined || checkout.status === "paid") return;
    await context.cache.orders.checkouts.set(orderId, { ...checkout, status: "paid" });
    const update = { orderId, status: "paid", totalCents: amount };
    await context.channels.orders.updates.trigger({ orderId }, "status.changed", update);
  },
});
