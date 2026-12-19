/** Looks a payment up by order. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const lookup = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.object({ reference: s.string() }),
  dependencies: { cache: ["moyasar.idempotency"] },
  handler: async ({ orderId }, context) => ({
    reference: (await context.cache.moyasar.idempotency.get(orderId)) ?? "none",
  }),
});
