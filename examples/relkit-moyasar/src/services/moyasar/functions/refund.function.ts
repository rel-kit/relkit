/** Refunds a paid payment in full or in part through Moyasar. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import { postPayment } from "../helpers/moyasar-api.js";

export const refund = defineFunction({
  input: z.object({ paymentId: z.string().min(1), amount: z.number().int().positive().optional() }),
  output: z.object({ paymentId: z.string(), status: z.string() }),
  dependencies: { databases: ["database"] },
  handler: async ({ paymentId, amount }, context) => {
    const body = amount === undefined ? {} : { amount };
    const payment = await postPayment(
      { url: context.env.MOYASAR_API_URL, secretKey: context.env.MOYASAR_SECRET_KEY },
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      body,
    );
    await context.database.payments.updateMany({
      where: { moyasarId: paymentId },
      data: { status: "refunded" },
    });
    return { paymentId: payment.id, status: payment.status };
  },
});
