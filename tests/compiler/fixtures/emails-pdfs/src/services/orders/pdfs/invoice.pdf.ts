import { definePdf } from "relkit/pdfs";
import { s } from "relkit/schema";

export default definePdf({
  id: "orders.invoice",
  input: s.object({ invoiceNumber: s.string() }),
  size: "letter",
  filename: ({ invoiceNumber }) => `invoice-${invoiceNumber}.pdf`,
});
