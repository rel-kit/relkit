/** Checks stock for a SKU; its input and output are ArkType schemas, and it can fail with an ArkType error. */
import { defineFunction } from "relkit/functions";
import { type } from "arktype";

export const checkStock = defineFunction({
  input: type({ sku: "string > 0", quantity: "number.integer > 0" }),
  output: type({ sku: "string", available: "number.integer >= 0" }),
  errors: ["orders.outOfStock"],
  handler: async ({ sku, quantity }, context) => {
    const available = sku === "sold-out" ? 0 : 100;
    if (quantity > available) return context.fail("orders.outOfStock", { sku, available });
    return { sku, available };
  },
});
