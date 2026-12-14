/** Renders the invoice and returns its bytes, which the test reads page by page. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const renderInvoice = defineFunction({
  input: s.object({ name: s.string() }),
  output: s.object({ filename: s.string(), contentType: s.string(), bytes: s.string() }),
  dependencies: { pdfs: ["billing.invoice"] },
  handler: async ({ name }, context) => {
    const pdf = await context.pdfs.billing.invoice.render({ name, lines: 30 });
    return {
      filename: pdf.filename,
      contentType: pdf.contentType,
      bytes: Buffer.from(pdf.bytes).toString("base64"),
    };
  },
});
