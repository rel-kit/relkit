await invokeFunction(
  paymentsCharge,
  { orderId: "o1" },
  { clients: { hooks: { payments: { getCustomer: fromTest } } } },
),
