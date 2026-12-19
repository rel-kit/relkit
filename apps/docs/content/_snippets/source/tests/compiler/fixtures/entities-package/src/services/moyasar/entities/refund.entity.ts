/** A refund of a payment. */
import { defineEntity } from "relkit/database";
import { Payment } from "./payment.entity.js";

export const Refund = defineEntity("Refund", (t) => ({
  id: t.id(),
  payment: () => t.belongsTo(Payment),
  amount: t.integer(),
}));
