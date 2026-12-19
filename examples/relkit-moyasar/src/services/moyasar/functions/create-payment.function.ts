/**
 * Charges an order through Moyasar once: a retry with the same order returns the payment that is
 * under way or paid. A declined payment is not kept, so the customer can try another card.
 */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { postPayment, statusOf } from "../helpers/moyasar-api.js";

export const createPayment = defineFunction({
  input: z.object({
    orderId: z.string().min(1),
    amount: z.number().int().positive(),
    token: z.string().min(1),
  }),
  output: z.object({
    paymentId: z.string(),
    status: z.string(),
    transactionUrl: z.string().nullable(),
  }),
  dependencies: {
    cache: ["moyasar.idempotency"],
    databases: ["database"],
    hooks: ["moyasar.getCustomer"],
  },
  errors: ["moyasar.declined"],
  handler: async ({ orderId, amount, token }, context) => {
    const known = await context.cache.moyasar.idempotency.get(orderId);
    const existing =
      known === undefined
        ? undefined
        : await context.database.payments.findOne({ where: { moyasarId: known } });
    if (existing)
      return { paymentId: existing.moyasarId, status: existing.status, transactionUrl: null };
    const customer = await context.hooks.moyasar.getCustomer({ orderId });
    const payment = await postPayment(
      { url: context.env.MOYASAR_API_URL, secretKey: context.env.MOYASAR_SECRET_KEY },
      "/payments",
      {
        amount,
        currency: context.props.currency,
        description: `Order ${orderId} for ${customer.name}`,
        callback_url: context.props.callbackUrl,
        source: { type: "token", token },
        metadata: { order_id: orderId, email: customer.email },
      },
    );
    const status = statusOf(payment.status);
    await context.database.payments.insert({
      data: { moyasarId: payment.id, orderId, amount, currency: payment.currency, status },
    });
    if (status === "failed")
      context.fail("moyasar.declined", { reason: payment.source?.message ?? "declined" });
    await context.cache.moyasar.idempotency.set(orderId, payment.id);
    return {
      paymentId: payment.id,
      status,
      transactionUrl: payment.source?.transaction_url ?? null,
    };
  },
});
