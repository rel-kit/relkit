/** Renders the invoice PDF and emails the receipt with it attached. */
import { emailSendFailed } from "relkit/emails";
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import invoice from "../pdfs/invoice.pdf.js";
import orderReceipt from "./order-receipt.email.js";

const line = z.object({
  description: z.string(),
  quantity: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
});

export default defineFunction({
  id: "orders.send-receipt",
  input: z.object({
    orderId: z.string(),
    customerName: z.string(),
    customerEmail: z.string(),
    lines: z.array(line).min(1),
  }),
  output: z.object({ emailId: z.string() }),
  // #region failures
  errors: [emailSendFailed],
  // #endregion failures
  // #region dependencies
  dependencies: { emails: { orderReceipt }, pdfs: { invoice } },
  // #endregion dependencies
  handler: async (input, context) => {
    // #region render-pdf
    const pdf = await context.pdfs.invoice.render({
      orderId: input.orderId,
      customerName: input.customerName,
      lines: input.lines,
    });
    // #endregion render-pdf
    const totalCents = input.lines.reduce(
      (sum, { quantity, unitPriceCents }) => sum + quantity * unitPriceCents,
      0,
    );
    // #region failures
    try {
      // #region send
      const sent = await context.emails.orderReceipt.send({
        to: input.customerEmail,
        input: { customerName: input.customerName, orderId: input.orderId, totalCents },
        attachments: [pdf],
        bcc: "audit@acme.dev",
        replyTo: "support@acme.dev",
        headers: { "List-Unsubscribe": "<https://acme.dev/unsubscribe>" },
        tags: { kind: "receipt" },
        idempotencyKey: `receipt/${input.orderId}`,
      });
      // #endregion send
      return { emailId: sent.id };
    } catch (error) {
      // reason, status and retryable say why. RelKit does not retry.
      if (error instanceof emailSendFailed) return error;
      throw error;
    }
    // #endregion failures
  },
});
