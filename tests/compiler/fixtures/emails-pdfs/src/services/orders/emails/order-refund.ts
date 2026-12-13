import { defineEmail } from "relkit/emails";
import { s } from "relkit/schema";

export default defineEmail({
  id: "orders.refund",
  input: s.object({ orderNumber: s.string() }),
  subject: "Your refund",
  template: "order-receipt",
});
