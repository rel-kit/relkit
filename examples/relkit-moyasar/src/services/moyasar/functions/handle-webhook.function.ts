/**
 * Handles a Moyasar webhook once per delivery: records the payment's new status, publishes `paid` or
 * `failed`, and keeps a receipt of a paid payment. Mount it behind `verifySignature`. The delivery is
 * recorded last, so a delivery that fails half way is handled again when Moyasar retries it; `paid`
 * and `failed` may then reach consumers twice.
 */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const handleWebhook = defineFunction({
  input: z.object({
    id: z.string().min(1),
    type: z.string(),
    data: z.object({
      id: z.string(),
      status: z.string(),
      amount: z.number().int(),
      source: z.object({ message: z.string().nullish() }).nullish(),
    }),
  }),
  output: z.object({ handled: z.boolean() }),
  dependencies: {
    databases: ["database"],
    events: ["moyasar.paid", "moyasar.failed"],
    buckets: ["moyasar.receipts"],
  },
  handler: async ({ id, type, data }, context) => {
    if (await context.database.webhookEvents.findOne({ where: { eventId: id } }))
      return { handled: false };
    const payment = await context.database.payments.findOne({ where: { moyasarId: data.id } });
    const status = statusOfEvent(type);
    if (payment && status !== undefined) {
      const { orderId } = payment;
      await context.database.payments.updateMany({
        where: { moyasarId: data.id },
        data: { status },
      });
      if (status === "failed") {
        const reason = data.source?.message ?? "failed";
        await context.events.moyasar.failed.publish({ paymentId: data.id, orderId, reason });
      } else {
        const receipt = {
          paymentId: data.id,
          orderId,
          amount: data.amount,
          currency: payment.currency,
        };
        const bytes = new TextEncoder().encode(JSON.stringify(receipt));
        await context.buckets.moyasar.receipts.put(`${orderId}.json`, bytes, {
          contentType: "application/json",
        });
        await context.events.moyasar.paid.publish({
          paymentId: data.id,
          orderId,
          amount: data.amount,
        });
      }
    }
    await context.database.webhookEvents.insert({
      data: { eventId: id, type, moyasarId: data.id },
    });
    return { handled: true };
  },
});

/**
 * Reads the payment status a webhook event reports.
 * @param type - The event's type, such as `payment_paid`.
 * @returns `paid` or `failed`, or `undefined` for an event the service does not act on.
 */
function statusOfEvent(type: string): "paid" | "failed" | undefined {
  if (type === "payment_paid") return "paid";
  return type === "payment_failed" ? "failed" : undefined;
}
