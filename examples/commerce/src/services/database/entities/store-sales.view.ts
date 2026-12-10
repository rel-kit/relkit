/** A database view over orders: each store's order count and revenue by status. */
import { defineView, sql } from "relkit/database";
import { Order } from "./order.entity.js";

export const StoreSales = defineView(
  "StoreSales",
  (t) => ({
    storeId: t.string().primary(),
    status: t.string().primary(),
    orders: t.integer(),
    revenueCents: t.integer(),
  }),
  {
    kind: "view",
    table: "store_sales",
    query: sql`select store_id, status, count(*) as orders, sum(total_cents) as revenue_cents from orders group by store_id, status`,
    reads: [Order],
  },
);
