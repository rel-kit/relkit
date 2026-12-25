const receipt = await context.notifications.orders.roadClosed.send({
  to: { group: `depot-${depot}` },
  input: { road },
  idempotencyKey: `closed/${road}`,
});
