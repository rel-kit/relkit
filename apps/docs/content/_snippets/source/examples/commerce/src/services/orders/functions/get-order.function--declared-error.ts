const getOrder = defineFunction({
  errors: [orderNotFound],
  handler: async (input, context) => {
    if (input.orderId === "missing") return new orderNotFound(input);
  },
});
