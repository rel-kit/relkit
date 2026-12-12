/** A two-page invoice: thirty lines of 40 points each do not fit one A4 page. */
import { definePdf } from "relkit/pdfs";
import { s } from "relkit/schema";

export default definePdf({
  id: "billing.invoice",
  input: s.object({ name: s.string(), lines: s.number() }),
  size: "a4",
  filename: ({ name }) => `invoice-${name}.pdf`,
  examples: { ada: { name: "Ada", lines: 30 } },
});
