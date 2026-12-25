/**
 * A store's orders. The `store` filter scopes every read to one store, every write is recorded in
 * the audit trail (who, which order, which fields; never a value), and a hook keeps an order in the
 * store it was placed in.
 */
import { defineEntity } from "relkit/database";
import { Customer } from "./customer.entity.js";

export const Order = defineEntity(
  "Order",
  (t) => ({
    id: t.id(),
    storeId: t.string().index(),
    status: t.enum(["pending", "paid", "cancelled"]).default("pending"),
    totalCents: t.integer(),
    // Shipping keeps the status: a shipped order still counts as paid in the sales reports.
    shippedAt: t.datetime().nullable(),
    customer: () => t.belongsTo(Customer),
  }),
  {
    filters: {
      store: {
        where: (params: { storeId: string }) => ({ storeId: params.storeId }),
        enabled: true,
      },
    },
    audit: true,
    hooks: {
      // The filter hides other stores' orders; this keeps an order from moving into one.
      beforeUpdate: ({ data }) => {
        if (data.storeId !== undefined) throw new Error("An order cannot move to another store");
      },
    },
  },
);
