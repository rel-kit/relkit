/** Prices an order, records its customer and charges it through the imported payments service. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { orderInput } from "../../../platform/schemas.js";

export const checkout = defineFunction({
  input: orderInput.extend({ paymentToken: z.string().min(1) }),
  output: z.object({
    orderId: z.string(),
    totalCents: z.number().int().nonnegative(),
    paymentId: z.string(),
    transactionUrl: z.string().nullable(),
  }),
  dependencies: {
    cache: ["orders.checkouts"],
    functions: ["orders.createOrder", "payments.createPayment"],
  },
  // A declined card answers as the payments service's own error; the order stays pending.
  errors: ["payments.declined"],
  handler: async ({ paymentToken, ...order }, context) => {
    const { orderId, totalCents } = await context.functions.orders.createOrder(order);
    await context.cache.orders.checkouts.set(orderId, {
      email: order.customerEmail,
      totalCents,
      status: "pending",
    });
    const payment = await context.functions.payments.createPayment({
      orderId,
      amount: totalCents,
      token: paymentToken,
    });
    return {
      orderId,
      totalCents,
      paymentId: payment.paymentId,
      transactionUrl: payment.transactionUrl,
    };
  },
});
