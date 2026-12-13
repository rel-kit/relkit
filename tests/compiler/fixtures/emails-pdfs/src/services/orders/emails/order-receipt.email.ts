import { defineEmail } from "relkit/emails";
import { s } from "relkit/schema";

export default defineEmail({
  id: "orders.receipt",
  input: s.object({ orderNumber: s.string() }),
  subject: ({ orderNumber }) => `Receipt ${orderNumber}`,
  examples: { paid: { orderNumber: "1001" } },
});
