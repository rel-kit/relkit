/** Sends a receipt with an Amazon SES option for this one email. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const sesReceipt = defineFunction({
  input: z.object({ customerEmail: z.string(), orderId: z.string() }),
  output: z.object({ emailId: z.string() }),
  dependencies: { emails: ["orders.receipt"] },
  handler: async ({ customerEmail, orderId }, context) => {
    // #region provider
    const sent = await context.emails.orders.receipt.send({
      to: customerEmail,
      input: { customerName: "Ada", orderId, totalCents: 12_500 },
      // The adapter's own options, typed by the entry's adapter.
      provider: { configurationSet: "receipts" },
    });
    // #endregion provider
    return { emailId: sent.id };
  },
});
