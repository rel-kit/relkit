/** Declares the order receipt email; its template is src/templates/emails/order-receipt.tsx. */
import { defineEmail } from "relkit/emails";
import { z } from "zod";

const orderReceipt = defineEmail({
  id: "orders.receipt",
  input: z.object({
    customerName: z.string(),
    orderId: z.string(),
    totalCents: z.number().int().nonnegative(),
    orderUrl: z.string().url(),
  }),
  subject: ({ orderId }) => `Your receipt for order ${orderId}`,
  from: "Acme Shop <shop@acme.dev>",
  // Named inputs for the Inspector and for `relkit check`; the first one loads by default.
  examples: {
    paid: {
      customerName: "Ada",
      orderId: "ord_1042",
      totalCents: 12_500,
      orderUrl: "https://acme.dev/orders/ord_1042",
    },
  },
});

export default orderReceipt;
