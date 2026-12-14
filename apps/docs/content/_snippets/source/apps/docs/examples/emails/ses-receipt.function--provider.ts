const sent = await context.emails.orders.receipt.send({
  to: customerEmail,
  input: { customerName: "Ada", orderId, totalCents: 12_500 },
  // The adapter's own options, typed by the entry's adapter.
  provider: { configurationSet: "receipts" },
});
