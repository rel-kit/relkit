/** Renders the invoice and returns its bytes, which the test reads page by page. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import invoice from "../pdfs/invoice.pdf.js";

export default defineFunction({
  id: "billing.render-invoice",
  input: s.object({ name: s.string() }),
  output: s.object({ filename: s.string(), contentType: s.string(), bytes: s.string() }),
  dependencies: { pdfs: { invoice } },
  handler: async ({ name }, context) => {
    const pdf = await context.pdfs.invoice.render({ name, lines: 30 });
    return {
      filename: pdf.filename,
      contentType: pdf.contentType,
      bytes: Buffer.from(pdf.bytes).toString("base64"),
    };
  },
});
