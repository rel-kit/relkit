export const getOrder = defineFunction({
  input: z.object({ orderId: z.string().min(1) }),
  output: z.object({ orderId: z.string(), status: z.string() }),
  errors: ["orders.notFound"],
  handler: async ({ orderId }, context) => {
    if (orderId === "missing") return context.fail("orders.notFound", { orderId });
    return { orderId, status: "placed" };
  },
});
