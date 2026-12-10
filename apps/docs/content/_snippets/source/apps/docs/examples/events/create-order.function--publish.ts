import orderCreated from "../events/order-created.event.js";
  dependencies: { events: { orderCreated } },
  handler: async (input, context) => {
    const order = { orderId: input.orderId, sku: input.sku, totalCents: input.quantity * 100 };
    await context.events.orderCreated.publish(order);
    return order;
  },
