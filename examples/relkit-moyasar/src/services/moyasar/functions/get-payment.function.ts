/** Reads a payment as the service last recorded it, or `null` when it has none by that ID. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const getPayment = defineFunction({
  input: z.object({ paymentId: z.string().min(1) }),
  output: z
    .object({
      paymentId: z.string(),
      orderId: z.string(),
      amount: z.number().int(),
      currency: z.string(),
      status: z.string(),
    })
    .nullable(),
  dependencies: { databases: ["database"] },
  handler: async ({ paymentId }, context) => {
    const payment = await context.database.payments.findOne({ where: { moyasarId: paymentId } });
    if (!payment) return null;
    const { orderId, amount, currency, status } = payment;
    return { paymentId, orderId, amount, currency, status };
  },
});
