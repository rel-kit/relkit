export default defineEmail({
  id: "orders.receipt",
  input: z.object({
    customerName: z.string(),
    orderId: z.string(),
    totalCents: z.number().int().nonnegative(),
  }),
  subject: ({ orderId }) => `Your receipt for order ${orderId}`,
  from: "Acme Shop <shop@acme.dev>",
  // The Inspector loads the first example; `relkit check` warns when there is none.
  examples: {
    paid: { customerName: "Ada", orderId: "ord_1042", totalCents: 12_500 },
  },
});
