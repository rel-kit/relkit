import { defineEmail } from "relkit/emails";
import { definePdf } from "relkit/pdfs";
import { z } from "zod";

export const receipt = defineEmail({
  id: "orders.receipt",
  input: z.object({ customerName: z.string(), orderId: z.string() }),
  subject: ({ orderId }) => `Receipt ${orderId}`,
  connection: "email",
  template: "order-receipt",
});

export const invoice = definePdf({
  id: "orders.invoice",
  input: z.object({ orderId: z.string(), theme: z.enum(["light", "dark"]).default("light") }),
  size: "a4",
  filename: ({ orderId }) => `invoice-${orderId}.pdf`,
  template: "invoice",
});
