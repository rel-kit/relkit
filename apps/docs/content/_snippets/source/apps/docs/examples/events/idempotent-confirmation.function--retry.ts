errors: ["orders.mailUnavailable"],
retry: { maxAttempts: 5, initialDelayMs: 1_000, maxDelayMs: 60_000, multiplier: 2 },
  const response = await fetch("https://mail.example.com/confirmations", {
    method: "POST",
    headers: { "content-type": "application/json", "idempotency-key": key },
    body: JSON.stringify({ orderId: order.orderId }),
    signal: context.signal,
  }).catch(() => undefined);
  if (!response?.ok) context.fail("orders.mailUnavailable", { orderId: order.orderId });
