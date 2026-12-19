/** Remembers a receipt for an order in the import's own cache. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const remember = defineFunction({
  input: s.object({ orderId: s.string(), receipt: s.string() }),
  output: s.object({ saved: s.boolean() }),
  dependencies: { cache: ["moyasar.receipts"] },
  handler: async ({ orderId, receipt }, context) => {
    await context.cache.moyasar.receipts.set(orderId, receipt);
    return { saved: true };
  },
});
