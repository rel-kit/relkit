import { defineFunction } from "relkit";
import { orderInput, orderOutput } from "../../platform/schemas.js";

export const create = defineFunction({
  id: "create",
  input: orderInput,
  output: orderOutput,
  dependencies: { cache: ["orders.prices"] },
  handler: async (input, context) => {
    await context.cache.orders.prices.get({ sku: input.sku });
    return { orderId: input.orderId, totalCents: 100 };
  },
});
