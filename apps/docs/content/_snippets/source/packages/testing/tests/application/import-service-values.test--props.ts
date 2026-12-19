await invokeFunction(
  paymentsCharge,
  { orderId: "o1" },
  { props: { payments: { sandbox: false, currency: "USD" } } },
),
