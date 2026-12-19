/** A payment, on the table `payments`. */
import { defineEntity } from "relkit/database";

export const Payment = defineEntity("Payment", (t) => ({
  id: t.id(),
  orderId: t.string().index(),
  amount: t.integer(),
  email: t.string(),
}));
