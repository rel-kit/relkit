/** Database service with one entity. */
import { defineDatabase, defineEntity } from "relkit/database";

export const Order = defineEntity("Order", (t) => ({
  id: t.string().primary(),
  sku: t.string(),
  quantity: t.integer(),
  status: t.enum(["placed", "shipped", "refunded"]),
}));

export default defineDatabase({ entities: { orders: Order } });
