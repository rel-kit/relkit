/** The invoice PDF; its template is src/templates/pdfs/invoice.tsx. */
import { definePdf } from "relkit/pdfs";
import { z } from "zod";

// #region descriptor
export default definePdf({
  id: "orders.invoice",
  input: z.object({
    orderId: z.string(),
    customerName: z.string(),
    lines: z.array(
      z.object({
        description: z.string(),
        quantity: z.number().int().positive(),
        unitPriceCents: z.number().int().nonnegative(),
      }),
    ),
    // The Inspector's light and dark toggle sets a field named `theme`.
    theme: z.enum(["light", "dark"]).default("light"),
  }),
  size: "a4",
  filename: ({ orderId }) => `invoice-${orderId}.pdf`,
  examples: {
    twoLines: {
      orderId: "ord_1042",
      customerName: "Ada",
      lines: [
        { description: "Notebook", quantity: 2, unitPriceCents: 2_500 },
        { description: "Fountain pen", quantity: 1, unitPriceCents: 7_500 },
      ],
    },
  },
});
// #endregion descriptor
