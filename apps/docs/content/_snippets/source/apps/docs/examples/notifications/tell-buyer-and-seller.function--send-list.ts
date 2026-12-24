const receipts = await context.notifications.orders.orderShipped.send({
  to: [buyerId, sellerId],
  input: { orderId, carrier },
  idempotencyKey: context.trigger.event.instanceId,
});
