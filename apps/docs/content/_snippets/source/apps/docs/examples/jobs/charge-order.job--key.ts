const response = await fetch("https://payments.example.com/charges", {
  method: "POST",
  headers: { "content-type": "application/json", "idempotency-key": `charge:${orderId}` },
  body: JSON.stringify({ orderId, amountCents }),
  signal: context.signal,
});
