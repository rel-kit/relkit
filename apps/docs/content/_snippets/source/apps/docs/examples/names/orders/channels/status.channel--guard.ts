dependencies: { functions: ["orders.getOrder"] },
client: {
  authorize: async ({ orderId }, context) => {
    const session = await context.auth.getSession();
    if (session === null) return false;
    const order = await context.functions.orders.getOrder({ orderId });
    return order.status !== "cancelled";
  },
},
