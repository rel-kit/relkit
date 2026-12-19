/** Reads the receipt of an order from the import's own cache. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const recall = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ receipt: s.string() }),
  dependencies: { cache: ["moyasar.receipts"] },
  handler: async ({ orderId }, context) => ({
    receipt: (await context.cache.moyasar.receipts.get(orderId)) ?? "none",
  }),
});
