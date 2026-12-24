await context.notifications.orders.roadClosed.send({
  to: { provider: { segment: "all-drivers" } },
  input: { road },
});
