/** A read-only view over the orders table. */
import { defineView, sql } from "relkit/database";
import { Order } from "./order.entity.js";

export const CustomerTotal = defineView(
  "CustomerTotal",
  (t) => ({ customerId: t.string(), total: t.float() }),
  {
    query: sql`select customer_id, sum(amount) as total from orders group by customer_id`,
    reads: [Order],
  },
);
