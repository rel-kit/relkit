/** Renders the invoice PDF and stores it in a bucket. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import invoice from "./invoice.pdf.js";
import receipts from "./receipts.bucket.js";

export default defineFunction({
  id: "orders.store-invoice",
  input: z.object({ orderId: z.string(), customerName: z.string() }),
  output: z.object({ key: z.string() }),
  // #region render
  dependencies: { pdfs: { invoice }, buckets: { receipts } },
  handler: async ({ orderId, customerName }, context) => {
    const pdf = await context.pdfs.invoice.render({
      orderId,
      customerName,
      lines: [{ description: "Notebook", quantity: 2, unitPriceCents: 2_500 }],
    });
    // { bytes, filename, contentType: "application/pdf" } fits a bucket's put as it is.
    await context.buckets.receipts.put(pdf.filename, pdf.bytes, { contentType: pdf.contentType });
    // #endregion render
    return { key: pdf.filename };
  },
});
