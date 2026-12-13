/** Sends a receipt with an Amazon SES option for this one email. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import orderReceipt from "./order-receipt.email.js";

export default defineFunction({
  id: "orders.send-ses-receipt",
  input: z.object({ customerEmail: z.string(), orderId: z.string() }),
  output: z.object({ emailId: z.string() }),
  dependencies: { emails: { orderReceipt } },
  handler: async ({ customerEmail, orderId }, context) => {
    // #region provider
    const sent = await context.emails.orderReceipt.send({
      to: customerEmail,
      input: { customerName: "Ada", orderId, totalCents: 12_500 },
      // The adapter's own options, typed by the entry's adapter.
      provider: { configurationSet: "receipts" },
    });
    // #endregion provider
    return { emailId: sent.id };
  },
});
