/** A customer of the shop. */
import { defineEntity } from "relkit/database";

export const Customer = defineEntity("Customer", (t) => ({
  id: t.id(),
  orderId: t.string().unique(),
  email: t.string(),
}));
