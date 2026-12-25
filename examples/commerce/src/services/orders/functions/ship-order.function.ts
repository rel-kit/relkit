/** Ships a paid order and tells its customer, when that customer has an account. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const shipOrder = defineFunction({
  input: z.object({
    storeId: z.string().min(1),
    orderId: z.coerce.number().int().positive(),
    carrier: z.string().min(1),
  }),
  output: z.object({ notified: z.boolean() }),
  dependencies: { databases: ["database"], notifications: ["orders.orderShipped"] },
  errors: ["orders.notFound"],
  handler: async ({ storeId, orderId, carrier }, context) => {
    const store = context.database.withFilters({ store: { storeId } });
    const order = await store.orders.findOne({
      where: { id: orderId, status: "paid", shippedAt: null },
      populate: ["customer"],
    });
    if (order === null) return context.fail("orders.notFound", { orderId: String(orderId) });
    // The filter decides between two requests that both read the order as not shipped.
    const shipped = await store.orders.updateMany({
      where: { id: orderId, status: "paid", shippedAt: null },
      data: { shippedAt: new Date() },
    });
    if (shipped === 0) return context.fail("orders.notFound", { orderId: String(orderId) });

    // Anybody can sign up with somebody else's address, so only a verified one gets the message.
    // Better Auth keeps addresses in lower case.
    const user = await context.database.authUsers.findOne({
      where: { email: order.customer.email.toLowerCase(), emailVerified: true },
    });
    if (user === null) return { notified: false };
    // Commits with the order: if the handler fails, nothing was sent.
    await context.notifications.orders.orderShipped.send({
      to: user.id,
      input: { orderId, carrier },
      idempotencyKey: `shipped/${orderId}`,
    });
    return { notified: true };
  },
});
