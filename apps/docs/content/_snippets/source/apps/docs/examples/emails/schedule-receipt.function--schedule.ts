const { id } = await receipt.send({
  to: customerEmail,
  input: { customerName: "Ada", orderId, totalCents: 12_500 },
  scheduledAt: "2027-01-05T09:00:00Z",
});
