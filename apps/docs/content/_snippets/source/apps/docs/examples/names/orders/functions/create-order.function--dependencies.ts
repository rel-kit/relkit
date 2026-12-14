export const createOrder = defineFunction({
  dependencies: {
    cache: ["orders.prices"],
    functions: ["billing.charge"],
    constants: ["orders.limits"],
  },
  handler: async (input, context) => {
    const quantity = Math.min(input.quantity, context.constants.orders.limits.maxItems);
    const unitCents = await context.cache.orders.prices.getOrSet(
      { sku: input.sku },
      async () => 1_000,
    );
    const totalCents = unitCents * quantity;
    const { receipt } = await context.functions.billing.charge({ totalCents });
    return { totalCents, receipt };
  },
});
