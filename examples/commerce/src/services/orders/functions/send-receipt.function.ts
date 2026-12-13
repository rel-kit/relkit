/** Renders the order invoice and emails the receipt with the invoice attached. */
import { defineFunction } from "relkit/functions";
import { emailSendFailed } from "relkit/emails";
import { z } from "zod";
import orderReceipt from "../emails/order-receipt.email.js";
import invoice from "../pdfs/invoice.pdf.js";

const line = z.object({
  description: z.string(),
  quantity: z.number().int().positive(),
  unitPriceCents: z.number().int().nonnegative(),
});

const sendReceipt = defineFunction({
  input: z.object({
    orderId: z.string(),
    customerName: z.string(),
    customerEmail: z.string().email(),
    lines: z.array(line).min(1),
  }),
  output: z.object({ receiptId: z.string() }),
  errors: [emailSendFailed],
  dependencies: { emails: { orderReceipt }, pdfs: { invoice } },
  handler: async (input, context) => {
    const pdf = await context.pdfs.invoice.render({
      orderId: input.orderId,
      customerName: input.customerName,
      lines: input.lines,
    });
    const totalCents = input.lines.reduce(
      (sum, { quantity, unitPriceCents }) => sum + quantity * unitPriceCents,
      0,
    );
    const sent = await context.emails.orderReceipt.send({
      to: input.customerEmail,
      input: {
        customerName: input.customerName,
        orderId: input.orderId,
        totalCents,
        orderUrl: `https://acme.dev/orders/${input.orderId}`,
      },
      // A rendered PDF is a valid attachment as is.
      attachments: [pdf],
      idempotencyKey: `receipt/${input.orderId}`,
    });
    return { receiptId: sent.id };
  },
});

export default sendReceipt;
