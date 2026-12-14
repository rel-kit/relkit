dependencies: { events: ["orders.created"] },
handler: async (input, context) => {
  const order = { orderId: input.orderId, sku: input.sku, totalCents: input.quantity * 100 };
  await context.events.orders.created.publish(order);
  return order;
},
