/** The table the view examples read. */
import { defineEntity } from "relkit/database";

export const Order = defineEntity("Order", (t) => ({
  id: t.id(),
  customerId: t.string(),
  amount: t.float(),
}));
