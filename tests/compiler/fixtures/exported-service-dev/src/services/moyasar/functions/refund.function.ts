/** Calls a hook that has no development value. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const refund = defineFunction({
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  dependencies: { hooks: ["moyasar.findRefund"] },
  handler: ({ orderId }, context) => context.hooks.moyasar.findRefund({ orderId }),
});
