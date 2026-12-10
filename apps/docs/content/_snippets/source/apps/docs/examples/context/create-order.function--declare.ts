const createOrder = defineFunction({
  // Everything the handler calls, declared once. The graph draws an edge for each entry.
  dependencies: {
    functions: { priceOrder },
    cache: { prices },
    events: { orderCreated },
    channels: { orderUpdates },
  },
  handler: async (input, context) => {
    const unitCents = await context.cache.prices.getOrSet({ sku: input.sku }, async () => 1_000);
    const { totalCents } = await context.functions.priceOrder({
      unitCents,
      quantity: input.quantity,
    });
    const order = { orderId: input.orderId, sku: input.sku, totalCents };
    await context.events.orderCreated.publish(order);
    await context.channels.orderUpdates.trigger({ orderId: order.orderId }, "created", {
      orderId: order.orderId,
      totalCents,
    });
    return order;
  },
});
