import { defineFunction } from "relkit";
import { s } from "relkit/schema";
import receipt from "../emails/order-receipt.email.js";
import invoice from "../pdfs/invoice.pdf.js";

export default defineFunction({
  id: "orders.close",
  input: s.object({ orderNumber: s.string() }),
  output: s.object({ ok: s.boolean() }),
  dependencies: { emails: { receipt }, pdfs: { invoice } },
  handler: async () => ({ ok: true }),
});
