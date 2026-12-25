import { defineEventFunction } from "relkit/events";

export const idempotentConfirmation = defineEventFunction({
  event: "orders.created",
  delivery: "durable",
  // #region retry
  errors: ["orders.mailUnavailable"],
  retry: { maxAttempts: 5, initialDelayMs: 1_000, maxDelayMs: 60_000, multiplier: 2 },
  // #endregion retry
  handler: async (order, context) => {
    // The instance ID is the same on every redelivery of this event, so it makes a stable key.
    const key = `confirmation:${context.trigger.event.instanceId}`;
    context.log.info("order.confirmation.sending", {
      orderId: order.orderId,
      attempt: context.trigger.delivery.attempt,
    });
    // #region retry
    const response = await fetch("https://mail.example.com/confirmations", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": key },
      body: JSON.stringify({ orderId: order.orderId }),
      signal: context.signal,
    }).catch(() => undefined);
    if (!response?.ok) context.fail("orders.mailUnavailable", { orderId: order.orderId });
    // #endregion retry
  },
});
