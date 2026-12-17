/** A payment of an order, with the status Moyasar last reported. */
import { defineEntity } from "relkit/database";

export const Payment = defineEntity("Payment", (t) => ({
  id: t.id(),
  moyasarId: t.string().unique(),
  orderId: t.string().index(),
  amount: t.integer(),
  currency: t.string(),
  status: t.enum(["initiated", "paid", "failed", "refunded"]).default("initiated"),
}));
