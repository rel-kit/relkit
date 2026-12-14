const results = await context.emails.orders.receipt.sendBatch(
  orders.map((order) => ({
    to: order.customerEmail,
    input: { customerName: order.customerName, orderId: order.orderId, totalCents: 0 },
  })),
);
// One result per item, in order: { id } or { error }.
const failed = orders.filter((_, index) => "error" in results[index]!);
