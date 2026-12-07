/** One saved order: its identity, item, quantity, price and the owner the auth chapter fills in. */
import { defineEntity } from "relkit/database";

export const Order = defineEntity(
  "Order",
  (t) => ({
    orderId: t.string().primary(),
    sku: t.string(),
    quantity: t.integer(),
    totalCents: t.integer(),
    ownerId: t.string().nullable(),
  }),
  { table: "orders" },
);
