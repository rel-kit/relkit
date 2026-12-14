/** Places an order in a store for a customer, found or added by email. The write is audited. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const placeOrder = defineFunction({
  input: z.object({
    storeId: z.string().min(1),
    email: z.string().email(),
    totalCents: z.number().int().positive(),
    status: z.enum(["pending", "paid"]).default("pending"),
  }),
  output: z.object({ orderId: z.number(), customerId: z.number() }),
  handler: async ({ storeId, email, totalCents, status }, context) => {
    const store = context.database.withFilters({ store: { storeId } });
    const customer =
      (await store.customers.findOne({ where: { email } })) ??
      (await store.customers.insert({ data: { storeId, email, name: null } }));
    const order = await store.orders.insert({
      data: { storeId, customer: customer.id, totalCents, status },
    });
    return { orderId: order.id, customerId: customer.id };
  },
});
