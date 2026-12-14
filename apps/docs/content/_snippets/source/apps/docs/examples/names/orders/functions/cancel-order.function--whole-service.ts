export const cancelOrder = defineFunction({
  dependencies: { functions: ["billing"] },
  handler: async ({ receipt }, context) => context.functions.billing.refund({ receipt }),
});
