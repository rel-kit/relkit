errors: [emailSendFailed],
  try {
    const sent = await context.emails.orders.receipt.send({
      to: input.customerEmail,
      input: { customerName: input.customerName, orderId: input.orderId, totalCents },
      attachments: [pdf],
      bcc: "audit@acme.dev",
      replyTo: "support@acme.dev",
      headers: { "List-Unsubscribe": "<https://acme.dev/unsubscribe>" },
      tags: { kind: "receipt" },
      idempotencyKey: `receipt/${input.orderId}`,
    });
    return { emailId: sent.id };
  } catch (error) {
    // reason, status and retryable say why. RelKit does not retry.
    if (error instanceof emailSendFailed) return error;
    throw error;
  }
