export const orderShipped = defineNotification({
  title: "Order shipped",
  description: "When your order leaves the warehouse.",
  input: z.object({ orderId: z.string(), carrier: z.string() }),
  content: ({ orderId, carrier }) => ({
    title: "Your order is on its way",
    body: `Order ${orderId} left with ${carrier}.`,
    url: `/orders/${orderId}`,
  }),
});
